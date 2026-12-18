import { FORMAT, UNSORTED_ID, type BookmarkRecord, type FolderRecord } from '#lib/core/types.ts';
import { checkBookmark, checkFolder, checkUrl } from '#lib/core/validate.ts';

/**
 * The bookmarks in memory, tombstones included, and the edits made to them. Every edit is a pure function: it reads
 * the library and returns the records to save, stamped with `now`. Nothing here reads or writes storage.
 */

export interface Library {
	folders: ReadonlyMap<string, FolderRecord>;
	bookmarks: ReadonlyMap<string, BookmarkRecord>;
}

/** Records to save: new versions of existing records, or new ones. */
export interface Change {
	folders: FolderRecord[];
	bookmarks: BookmarkRecord[];
}

export const NO_CHANGE: Change = { folders: [], bookmarks: [] };

export function emptyLibrary(): Library {
	return { folders: new Map(), bookmarks: new Map() };
}

/** The library with these records in place of the ones they replace. */
export function applyChange(lib: Library, change: Change): Library {
	const folders = new Map(lib.folders);
	const bookmarks = new Map(lib.bookmarks);
	for (const f of change.folders) folders.set(f.id, f);
	for (const b of change.bookmarks) bookmarks.set(b.id, b);
	return { folders, bookmarks };
}

const byOrder = (a: FolderRecord, b: FolderRecord) => a.order - b.order || a.name.localeCompare(b.name);

/** A folder that isn't deleted, or undefined. */
export function liveFolder(lib: Library, id: string): FolderRecord | undefined {
	const f = lib.folders.get(id);
	return f && !f.deleted ? f : undefined;
}

/**
 * The folders directly inside `parentId` (null for the top level), in order. A folder whose parent is missing or
 * deleted shows at the top level, so nothing is ever unreachable.
 */
export function childFolders(lib: Library, parentId: string | null): FolderRecord[] {
	const out: FolderRecord[] = [];
	for (const f of lib.folders.values()) {
		if (f.deleted) continue;
		const parent = f.parentId !== null && liveFolder(lib, f.parentId) ? f.parentId : null;
		if (parent === parentId) out.push(f);
	}
	return out.sort(byOrder);
}

/** Every live folder under `id`, at any depth. */
export function descendants(lib: Library, id: string): FolderRecord[] {
	const out: FolderRecord[] = [];
	const visit = (parent: string) => {
		for (const f of childFolders(lib, parent)) {
			out.push(f);
			visit(f.id);
		}
	};
	visit(id);
	return out;
}

/** The folder a bookmark shows in: its own, or Unsorted when that folder is missing or deleted. */
export function homeOf(lib: Library, b: BookmarkRecord): string {
	return liveFolder(lib, b.folderId) ? b.folderId : UNSORTED_ID;
}

/** The live bookmarks in a folder, newest first. */
export function bookmarksIn(lib: Library, folderId: string): BookmarkRecord[] {
	return [...lib.bookmarks.values()].filter((b) => !b.deleted && homeOf(lib, b) === folderId).sort(newestFirst);
}

export function newestFirst(a: BookmarkRecord, b: BookmarkRecord): number {
	return b.created.localeCompare(a.created) || a.id.localeCompare(b.id);
}

/** The folder's name with the names of the folders it is inside: "Work / Clients". */
export function folderPath(lib: Library, id: string): string {
	const names: string[] = [];
	const seen = new Set<string>();
	for (let f = liveFolder(lib, id); f && !seen.has(f.id); f = f.parentId ? liveFolder(lib, f.parentId) : undefined) {
		seen.add(f.id);
		names.unshift(f.name);
	}
	return names.join(' / ');
}

/**
 * Every live folder in tree order, with its path as a label, for choosing a folder from a list. `except` leaves out
 * a folder and everything inside it (the places a folder can't be moved into).
 */
export function folderOptions(lib: Library, except?: string): { id: string; label: string }[] {
	const out: { id: string; label: string }[] = [];
	const visit = (parent: string | null) => {
		for (const f of childFolders(lib, parent)) {
			if (f.id === except) continue;
			out.push({ id: f.id, label: folderPath(lib, f.id) });
			visit(f.id);
		}
	};
	visit(null);
	return out;
}

function nextOrder(lib: Library, parentId: string | null): number {
	return childFolders(lib, parentId).reduce((max, f) => Math.max(max, f.order + 1), 0);
}

function cleanName(name: string): string {
	const n = name.trim();
	if (!n) throw new Error('A folder needs a name.');
	return n;
}

/** The Unsorted folder, made when it is missing (a new library, or one whose Unsorted was never saved). */
/**
 * When a newly made Unsorted says it was last changed. Every device makes its own Unsorted when it has none, so it
 * carries this fixed early time rather than the moment it was made: then any real change to Unsorted, on any device,
 * is newer and wins in sync.
 */
export const UNSORTED_MADE = '2000-01-01T00:00:00.000Z';

export function ensureUnsorted(lib: Library): Change {
	if (liveFolder(lib, UNSORTED_ID)) return NO_CHANGE;
	const f = checkFolder({ format: FORMAT, id: UNSORTED_ID, name: 'Unsorted', parentId: null, order: 0, updated: UNSORTED_MADE, deleted: null });
	return { folders: [f], bookmarks: [] };
}

export function addFolder(lib: Library, input: { name: string; parentId: string | null }, now: string, id: string): Change {
	if (input.parentId !== null && !liveFolder(lib, input.parentId)) throw new Error('That folder no longer exists.');
	const f = checkFolder({ format: FORMAT, id, name: cleanName(input.name), parentId: input.parentId, order: nextOrder(lib, input.parentId), updated: now, deleted: null });
	return { folders: [f], bookmarks: [] };
}

/** Renames a folder and/or moves it inside another (null for the top level). A folder can't go inside itself. */
export function editFolder(lib: Library, id: string, input: { name?: string; parentId?: string | null }, now: string): Change {
	const f = liveFolder(lib, id);
	if (!f) throw new Error('That folder no longer exists.');
	const parentId = input.parentId === undefined ? f.parentId : input.parentId;
	if (parentId !== null) {
		if (!liveFolder(lib, parentId)) throw new Error('The folder to move it into no longer exists.');
		if (parentId === id || descendants(lib, id).some((d) => d.id === parentId)) throw new Error("A folder can't go inside itself.");
	}
	const moved = parentId !== f.parentId;
	const next = checkFolder({
		...f,
		name: input.name === undefined ? f.name : cleanName(input.name),
		parentId,
		order: moved ? nextOrder(lib, parentId) : f.order,
		updated: now
	});
	return { folders: [next], bookmarks: [] };
}

/** What deleting a folder takes with it, for the confirmation. */
export function folderContents(lib: Library, id: string): { folders: number; bookmarks: number } {
	const ids = [id, ...descendants(lib, id).map((f) => f.id)];
	return { folders: ids.length - 1, bookmarks: ids.reduce((n, f) => n + bookmarksIn(lib, f).length, 0) };
}

/** Deletes a folder with every folder and bookmark inside it. Unsorted can't be deleted. */
export function deleteFolder(lib: Library, id: string, now: string): Change {
	if (id === UNSORTED_ID) throw new Error("Unsorted can't be deleted: new bookmarks go there.");
	const f = liveFolder(lib, id);
	if (!f) return NO_CHANGE;
	const gone = [f, ...descendants(lib, id)];
	const ids = new Set(gone.map((g) => g.id));
	return {
		folders: gone.map((g) => ({ ...g, updated: now, deleted: now })),
		bookmarks: [...lib.bookmarks.values()].filter((b) => !b.deleted && ids.has(homeOf(lib, b))).map((b) => ({ ...b, updated: now, deleted: now }))
	};
}

export interface BookmarkInput {
	url: string;
	pageTitle?: string;
	title?: string;
	description?: string;
	folderId: string;
}

/** Adds https:// to an address typed without a scheme ("example.com"), then checks it. */
export function normalizeUrl(raw: string): string {
	const t = raw.trim();
	if (!t) throw new Error('A bookmark needs an address.');
	return checkUrl(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`);
}

export function addBookmark(lib: Library, input: BookmarkInput, now: string, id: string): Change {
	if (!liveFolder(lib, input.folderId)) throw new Error('That folder no longer exists.');
	const b = checkBookmark({
		format: FORMAT,
		id,
		url: normalizeUrl(input.url),
		pageTitle: input.pageTitle?.trim() ?? '',
		title: input.title?.trim() ?? '',
		description: input.description?.trim() ?? '',
		folderId: input.folderId,
		tags: [],
		created: now,
		updated: now,
		deleted: null
	});
	return { folders: [], bookmarks: [b] };
}

export function editBookmark(lib: Library, id: string, input: Partial<BookmarkInput>, now: string): Change {
	const b = lib.bookmarks.get(id);
	if (!b || b.deleted) throw new Error('That bookmark no longer exists.');
	if (input.folderId !== undefined && !liveFolder(lib, input.folderId)) throw new Error('That folder no longer exists.');
	const next = checkBookmark({
		...b,
		url: input.url === undefined ? b.url : normalizeUrl(input.url),
		pageTitle: input.pageTitle === undefined ? b.pageTitle : input.pageTitle.trim(),
		title: input.title === undefined ? b.title : input.title.trim(),
		description: input.description === undefined ? b.description : input.description.trim(),
		folderId: input.folderId ?? b.folderId,
		updated: now
	});
	return { folders: [], bookmarks: [next] };
}

export function deleteBookmark(lib: Library, id: string, now: string): Change {
	const b = lib.bookmarks.get(id);
	if (!b || b.deleted) return NO_CHANGE;
	return { folders: [], bookmarks: [{ ...b, updated: now, deleted: now }] };
}

/** An address in one standard form, so `https://a.test` and `https://a.test/` count as the same page. */
export function sameUrlKey(url: string): string {
	try {
		return new URL(url).href;
	} catch {
		return url;
	}
}

/** The live bookmark saved for this address, if there is one. */
export function findByUrl(lib: Library, url: string): BookmarkRecord | undefined {
	const key = sameUrlKey(url);
	for (const b of lib.bookmarks.values()) if (!b.deleted && sameUrlKey(b.url) === key) return b;
	return undefined;
}

/**
 * Saves the page someone is looking at (quick save, the right-click menu, the shortcut). A page already saved isn't
 * saved twice: `existing` is the bookmark it is saved as, and the change is empty. Saving to Unsorted makes it first
 * when it is missing.
 */
export function savePage(
	lib: Library,
	page: { url: string; title: string },
	folderId: string,
	now: string,
	id: string,
	ownTitle = ''
): { change: Change; existing?: BookmarkRecord } {
	const existing = findByUrl(lib, page.url);
	if (existing) return { change: NO_CHANGE, existing };
	const unsorted = folderId === UNSORTED_ID ? ensureUnsorted(lib) : NO_CHANGE;
	// A title typed to match the page's own is no title of yours.
	const title = ownTitle.trim() === page.title.trim() ? '' : ownTitle;
	const added = addBookmark(applyChange(lib, unsorted), { url: page.url, pageTitle: page.title, title, folderId }, now, id);
	return { change: { folders: unsorted.folders, bookmarks: added.bookmarks } };
}
