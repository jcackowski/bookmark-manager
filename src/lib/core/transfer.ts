import { applyChange, bookmarksIn, childFolders, ensureTag, findByUrl, liveTags, sameUrlKey, tagsOf, type Change, type Library } from '#lib/core/library.ts';
import { parseNetscape, writeNetscape, type ExportNode, type ParsedFolder } from '#lib/core/netscape.ts';
import { FORMAT, shownTitle, type BookmarkRecord, type FolderRecord, type SettingsRecord, type TagMark, type TagRecord } from '#lib/core/types.ts';
import { upgradeBookmark, upgradeFolder, upgradeSettings, upgradeTag } from '#lib/core/upgrade.ts';
import { checkBookmark, checkFolder, checkSettings, checkTag } from '#lib/core/validate.ts';

/**
 * Export and import: the app's own bookmarks.json (every record as stored, readable, merged back by id) and the
 * browser bookmark file (.html) that every browser reads and writes.
 */

export const EXPORT_APP = 'bookmark-manager';

export interface ExportFile {
	app: typeof EXPORT_APP;
	format: typeof FORMAT;
	exported: string;
	folders: FolderRecord[];
	bookmarks: BookmarkRecord[];
	/** From format 5 on; earlier files have none. */
	tags: TagRecord[];
	/** From format 3 on; earlier files have none. */
	settings: SettingsRecord[];
}

/** Every folder and bookmark outside Trash, folders in tree order and bookmarks by folder in each folder's sort, the tags, and the settings. */
export function exportJson(lib: Library, now: string): ExportFile {
	const folders: FolderRecord[] = [];
	const bookmarks: BookmarkRecord[] = [];
	const visit = (parent: string | null) => {
		for (const f of childFolders(lib, parent)) {
			folders.push(f);
			bookmarks.push(...bookmarksIn(lib, f.id));
			visit(f.id);
		}
	};
	visit(null);
	return { app: EXPORT_APP, format: FORMAT, exported: now, folders, bookmarks, tags: liveTags(lib), settings: [...lib.settings.values()] };
}

/** The library as a browser bookmark file; your own title is the one written, with each bookmark's tags. */
export function exportHtml(lib: Library): string {
	const node = (parent: string | null, name: string): ExportNode => ({
		name,
		folders: childFolders(lib, parent).map((f) => node(f.id, f.name)),
		bookmarks: parent === null ? [] : bookmarksIn(lib, parent).map((b) => ({ url: b.url, title: shownTitle(b), description: b.notes, added: b.created, tags: tagsOf(lib, b).map((t) => t.name) }))
	});
	return writeNetscape(node(null, 'Bookmarks'));
}

export interface ImportCounts {
	folders: number;
	bookmarks: number;
	/** Pages already saved (or saved twice in the file), not added again. */
	alreadySaved: number;
	/** Entries that aren't web pages (browser-internal addresses, scripts) or can't be stored. */
	skipped: number;
}

/**
 * A browser bookmark file as records: everything goes into one new top-level folder named `rootName`, keeping the
 * file's folders. Pages already saved, and repeats within the file, are left out. When nothing is left to add, the
 * change is empty and `rootId` is null, so an import of nothing new makes no folders.
 */
export function importHtml(lib: Library, html: string, rootName: string, now: string, newId: () => string): { change: Change; rootId: string | null; counts: ImportCounts } {
	const tree = parseNetscape(html);
	const change: Change = { folders: [], bookmarks: [], tags: [] };
	/** The library with the tags made so far, so a tag named twice in the file is made once. */
	let withTags = lib;
	const marksFor = (names: string[]): Record<string, TagMark> => {
		const out: Record<string, TagMark> = {};
		for (const name of names) {
			try {
				const { id, change: made } = ensureTag(withTags, name, now);
				if (made.tags?.length) {
					change.tags!.push(...made.tags);
					withTags = applyChange(withTags, made);
				}
				out[id] = { on: true, at: now };
			} catch {
				// A name a tag can't have (too long): the bookmark comes in without it.
			}
		}
		return out;
	};
	const counts: ImportCounts = { folders: 0, bookmarks: 0, alreadySaved: 0, skipped: 0 };
	const seen = new Set<string>();
	const topOrder = childFolders(lib, null).reduce((max, f) => Math.max(max, f.order + 1), 0);

	const addFolder = (name: string, parentId: string | null, order: number): string => {
		// Browsers keep bookmarks in the order you put them, so imported folders list them that way.
		const f = checkFolder({ format: FORMAT, id: newId(), name: name.slice(0, 2000), parentId, order, sort: 'manual', icon: null, updated: now, trashed: null, deleted: null });
		change.folders.push(f);
		return f.id;
	};

	const fill = (folder: ParsedFolder, folderId: string) => {
		let order = 0;
		let position = 0;
		for (const item of folder.children) {
			if (item.kind === 'folder') {
				counts.folders++;
				fill(item, addFolder(item.name, folderId, order++));
				continue;
			}
			const key = sameUrlKey(item.url);
			if (seen.has(key) || findByUrl(lib, item.url)) {
				counts.alreadySaved++;
				continue;
			}
			const created = item.addDate ? new Date(item.addDate * 1000).toISOString() : now;
			try {
				change.bookmarks.push(
					checkBookmark({
						format: FORMAT,
						id: newId(),
						url: item.url,
						pageTitle: item.title.slice(0, 2000),
						title: '',
						notes: item.description.slice(0, 10_000),
						folderId,
						tags: marksFor(item.tags),
						order: position,
						image: '',
						icon: '',
						created,
						updated: now,
						trashed: null,
						deleted: null
					})
				);
				seen.add(key);
				position++;
				counts.bookmarks++;
			} catch {
				counts.skipped++;
			}
		}
	};

	const rootId = addFolder(rootName, null, topOrder);
	fill(tree, rootId);
	if (counts.bookmarks === 0) return { change: { folders: [], bookmarks: [] }, rootId: null, counts };
	// Only the tags some imported bookmark has: one skipped as already saved leaves its tags out.
	const used = new Set(change.bookmarks.flatMap((b) => Object.keys(b.tags)));
	change.tags = change.tags!.filter((t) => used.has(t.id));
	return { change, rootId, counts };
}

/**
 * A bookmarks.json from this app as records to merge: each one is saved unless the library has a newer copy (the
 * store keeps the newer one), so importing a backup never undoes later edits or deletions. Records come upgraded to
 * the current format; `format` is the file's own.
 */
export function readExport(text: string): { change: Change; invalid: number; format: number } {
	let data: unknown;
	try {
		data = JSON.parse(text);
	} catch {
		throw new Error("This file isn't valid JSON.");
	}
	const o = data as Partial<ExportFile> | null;
	if (!o || typeof o !== 'object' || o.app !== EXPORT_APP) throw new Error("This isn't a bookmarks.json exported from this app.");
	if (typeof o.format !== 'number' || o.format > FORMAT) throw new Error('This bookmarks.json was made by a newer version of the app.');
	const change = { folders: [] as FolderRecord[], bookmarks: [] as BookmarkRecord[], tags: [] as TagRecord[], settings: [] as SettingsRecord[] };
	let invalid = 0;
	for (const t of Array.isArray(o.tags) ? o.tags : []) {
		try {
			change.tags.push(checkTag(upgradeTag(t)));
		} catch {
			invalid++;
		}
	}
	for (const s of Array.isArray(o.settings) ? o.settings : []) {
		try {
			change.settings.push(checkSettings(upgradeSettings(s)));
		} catch {
			invalid++;
		}
	}
	for (const f of Array.isArray(o.folders) ? o.folders : []) {
		try {
			change.folders.push(checkFolder(upgradeFolder(f)));
		} catch {
			invalid++;
		}
	}
	for (const b of Array.isArray(o.bookmarks) ? o.bookmarks : []) {
		try {
			change.bookmarks.push(checkBookmark(upgradeBookmark(b)));
		} catch {
			invalid++;
		}
	}
	return { change, invalid, format: o.format };
}

/** How many records of a merge were taken, as against kept because the library's copy was newer. */
export function mergedCounts(sent: Change, saved: Change): { folders: number; bookmarks: number; keptNewer: number } {
	const taken = <R extends { updated: string }>(a: R[], b: R[]) => a.filter((r, i) => b[i]?.updated === r.updated).length;
	const folders = taken(sent.folders, saved.folders);
	const bookmarks = taken(sent.bookmarks, saved.bookmarks);
	return { folders, bookmarks, keptNewer: sent.folders.length + sent.bookmarks.length - folders - bookmarks };
}
