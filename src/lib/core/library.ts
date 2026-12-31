import { sameIcon } from '#lib/core/folder-icons.ts';
import { cleanTagName, newTagId, tagIdsOn, tagKey } from '#lib/core/tags.ts';
import { erased, FORMAT, SETTINGS_ID, shownTitle, startOrder, UNSORTED_ID, type BookmarkRecord, type FolderIcon, type FolderRecord, type FolderSort, type SettingsRecord, type Sort, type TagRecord } from '#lib/core/types.ts';
import { checkBookmark, checkFolder, checkSettings, checkTag, checkUrl, tagNameProblem } from '#lib/core/validate.ts';

/**
 * The bookmarks in memory, tombstones included, and the edits made to them. Every edit is a pure function: it reads
 * the library and returns the records to save, stamped with `now`. Nothing here reads or writes storage.
 *
 * Three states a record can be in: live; in Trash (`trashed` set on it, or on a folder it's inside); deleted for
 * good (`deleted` set, a tombstone kept so the deletion reaches other devices).
 */

export interface Library {
	folders: ReadonlyMap<string, FolderRecord>;
	bookmarks: ReadonlyMap<string, BookmarkRecord>;
	tags: ReadonlyMap<string, TagRecord>;
	/** The settings record, under SETTINGS_ID, once anything was set. */
	settings: ReadonlyMap<string, SettingsRecord>;
}

/** Records to save: new versions of existing records, or new ones. Most edits change no tags or settings, so they may leave them out. */
export interface Change {
	folders: FolderRecord[];
	bookmarks: BookmarkRecord[];
	tags?: TagRecord[];
	settings?: SettingsRecord[];
}

export const NO_CHANGE: Change = { folders: [], bookmarks: [] };

export function emptyLibrary(): Library {
	return { folders: new Map(), bookmarks: new Map(), tags: new Map(), settings: new Map() };
}

/** The library with these records in place of the ones they replace. */
export function applyChange(lib: Library, change: Change): Library {
	const folders = new Map(lib.folders);
	const bookmarks = new Map(lib.bookmarks);
	for (const f of change.folders) folders.set(f.id, f);
	for (const b of change.bookmarks) bookmarks.set(b.id, b);
	const replaced = <R extends { id: string }>(map: ReadonlyMap<string, R>, list: R[] = []): ReadonlyMap<string, R> => {
		if (!list.length) return map;
		const out = new Map(map);
		for (const r of list) out.set(r.id, r);
		return out;
	};
	return { folders, bookmarks, tags: replaced(lib.tags, change.tags), settings: replaced(lib.settings, change.settings) };
}

/** Two changes as one. */
function both(a: Change, b: Change): Change {
	return { folders: [...a.folders, ...b.folders], bookmarks: [...a.bookmarks, ...b.bookmarks], tags: [...(a.tags ?? []), ...(b.tags ?? [])], settings: [...(a.settings ?? []), ...(b.settings ?? [])] };
}

const byOrder = (a: FolderRecord, b: FolderRecord) => a.order - b.order || a.name.localeCompare(b.name);

/** A folder that isn't deleted for good (it may be in Trash), or undefined. */
function existingFolder(lib: Library, id: string): FolderRecord | undefined {
	const f = lib.folders.get(id);
	return f && !f.deleted ? f : undefined;
}

/** The folder a folder is inside: its parent while that exists, else null (the top level). */
function parentOf(lib: Library, f: FolderRecord): string | null {
	return f.parentId !== null && existingFolder(lib, f.parentId) ? f.parentId : null;
}

/** The folder a folder is inside, or null for the top level (also when its parent is gone). */
export function parentFolder(lib: Library, id: string): string | null {
	const f = existingFolder(lib, id);
	return f ? parentOf(lib, f) : null;
}

/** Whether a folder is in Trash: moved there itself, or inside a folder that was. */
export function folderInTrash(lib: Library, id: string): boolean {
	const seen = new Set<string>();
	for (let f = existingFolder(lib, id); f && !seen.has(f.id); f = f.parentId ? existingFolder(lib, f.parentId) : undefined) {
		if (f.trashed) return true;
		seen.add(f.id);
	}
	return false;
}

/** A folder that is neither deleted nor in Trash, or undefined. */
export function liveFolder(lib: Library, id: string): FolderRecord | undefined {
	const f = existingFolder(lib, id);
	return f && !folderInTrash(lib, id) ? f : undefined;
}

/**
 * The folders directly inside `parentId` (null for the top level) and not in Trash themselves, in order. A folder
 * whose parent is deleted for good shows at the top level, so nothing is ever unreachable. Inside a folder that is in
 * Trash this lists its contents, which are in Trash with it.
 */
export function childFolders(lib: Library, parentId: string | null): FolderRecord[] {
	const out: FolderRecord[] = [];
	for (const f of lib.folders.values()) if (!f.deleted && !f.trashed && parentOf(lib, f) === parentId) out.push(f);
	return out.sort(byOrder);
}

/** Every folder under `id` at any depth, leaving out those moved to Trash on their own. */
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

/** The folder a bookmark shows in: its own, or Unsorted when that folder is deleted for good. */
export function homeOf(lib: Library, b: BookmarkRecord): string {
	return existingFolder(lib, b.folderId) ? b.folderId : UNSORTED_ID;
}

/** Whether a bookmark is in Trash: moved there itself, or in a folder that is. */
export function bookmarkInTrash(lib: Library, b: BookmarkRecord): boolean {
	return !!b.trashed || folderInTrash(lib, homeOf(lib, b));
}

/** Bookmarks in the order a sort lists them. Returns a new array. */
export function sortBookmarks(list: readonly BookmarkRecord[], sort: Sort): BookmarkRecord[] {
	const out = [...list];
	return out.sort(COMPARE[sort]);
}

const byName = (a: BookmarkRecord, b: BookmarkRecord) => shownTitle(a).localeCompare(shownTitle(b), undefined, { numeric: true, sensitivity: 'base' });

export function newestFirst(a: BookmarkRecord, b: BookmarkRecord): number {
	return b.created.localeCompare(a.created) || a.id.localeCompare(b.id);
}

const COMPARE: Record<Sort, (a: BookmarkRecord, b: BookmarkRecord) => number> = {
	manual: (a, b) => a.order - b.order || a.id.localeCompare(b.id),
	'date-desc': newestFirst,
	'date-asc': (a, b) => newestFirst(b, a),
	'name-asc': (a, b) => byName(a, b) || newestFirst(a, b),
	'name-desc': (a, b) => byName(b, a) || newestFirst(a, b)
};

/** The bookmarks in a folder that aren't in Trash themselves, in the folder's sort. */
export function bookmarksIn(lib: Library, folderId: string): BookmarkRecord[] {
	const list = [...lib.bookmarks.values()].filter((b) => !b.deleted && !b.trashed && homeOf(lib, b) === folderId);
	return sortBookmarks(list, existingFolder(lib, folderId)?.sort ?? 'date-desc');
}

/** Every bookmark that isn't deleted or in Trash, whatever its folder, in the given sort. */
export function allBookmarks(lib: Library, sort: Sort): BookmarkRecord[] {
	return sortBookmarks(
		[...lib.bookmarks.values()].filter((b) => !b.deleted && !bookmarkInTrash(lib, b)),
		sort
	);
}

/** The names of the folders a folder is inside, outermost first, then its own. */
export function folderNames(lib: Library, id: string): string[] {
	const names: string[] = [];
	const seen = new Set<string>();
	for (let f = existingFolder(lib, id); f && !seen.has(f.id); f = f.parentId ? existingFolder(lib, f.parentId) : undefined) {
		seen.add(f.id);
		names.unshift(f.name);
	}
	return names;
}

/** The folder's name with the names of the folders it is inside: "Work / Clients". */
export function folderPath(lib: Library, id: string): string {
	return folderNames(lib, id).join(' / ');
}

/**
 * A folder's path (from `folderNames`) short enough for `fits`: outer folders give way to "…" first, since the last
 * name says which folder it is. That name always stays, even when it's too long by itself.
 */
export function fitPath(names: readonly string[], fits: (text: string) => boolean): string {
	const full = names.join(' / ');
	if (names.length < 2 || fits(full)) return full;
	for (let from = 1; from < names.length - 1; from++) {
		const text = `… / ${names.slice(from).join(' / ')}`;
		if (fits(text)) return text;
	}
	return `… / ${names[names.length - 1]}`;
}

/**
 * Every live folder in tree order, with its path as a label, for choosing a folder from a list. `except` leaves out
 * folders and everything inside them (the places those folders can't be moved into). Where a folder is to go, pass
 * `folderPlaces` instead: Unsorted takes no folders.
 */
export function folderOptions(lib: Library, except: readonly string[] = []): { id: string; label: string }[] {
	const out: { id: string; label: string }[] = [];
	const visit = (parent: string | null) => {
		for (const f of childFolders(lib, parent)) {
			if (except.includes(f.id)) continue;
			out.push({ id: f.id, label: folderPath(lib, f.id) });
			visit(f.id);
		}
	};
	visit(null);
	return out;
}

/**
 * The folders shown in the folder tree under `parentId`: Unsorted is a fixed place of its own, not one of them. The
 * top level is in its folder sort; folders inside others are in their own order.
 */
export function treeFolders(lib: Library, parentId: string | null): FolderRecord[] {
	const out = childFolders(lib, parentId).filter((f) => f.id !== UNSORTED_ID);
	const sort = parentId === null ? topFolderSort(lib) : 'manual';
	if (sort === 'manual') return out;
	const dir = sort === 'name-asc' ? 1 : -1;
	return out.sort((a, b) => dir * a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) || a.order - b.order);
}

/** A folder inside the open one, with the first of the bookmarks directly in it and how many it has. */
export interface FolderGroup {
	folder: FolderRecord;
	bookmarks: BookmarkRecord[];
	count: number;
}

/**
 * The folders directly inside `parentId` that have bookmarks directly in them, in the tree's order, each with its first
 * `most` bookmarks in its own sort.
 */
export function folderGroups(lib: Library, parentId: string, most: number): FolderGroup[] {
	return treeFolders(lib, parentId).flatMap((folder) => {
		const all = bookmarksIn(lib, folder.id);
		return all.length ? [{ folder, bookmarks: all.slice(0, most), count: all.length }] : [];
	});
}

/** How the top-level folders are listed: the synced setting, else in your own order. */
export function topFolderSort(lib: Library): FolderSort {
	return lib.settings.get(SETTINGS_ID)?.topFolderSort ?? 'manual';
}

export function setTopFolderSort(lib: Library, sort: FolderSort, now: string): Change {
	if (topFolderSort(lib) === sort) return NO_CHANGE;
	return { folders: [], bookmarks: [], settings: [checkSettings({ format: FORMAT, id: SETTINGS_ID, topFolderSort: sort, updated: now })] };
}

/**
 * The top level switched to your own order, starting from the order it's shown in, so nothing moves: what a reorder
 * there begins with while it's listed by name. Nothing when it's already in your own order.
 */
export function topToManual(lib: Library, now: string): Change {
	if (topFolderSort(lib) === 'manual') return NO_CHANGE;
	const folders = treeFolders(lib, null).flatMap((f, i) => (f.order === i ? [] : [checkFolder({ ...f, order: i, updated: now })]));
	return { ...setTopFolderSort(lib, 'manual', now), folders };
}

/** Two edits as one change, the second made against the library as the first left it; a record changed twice appears once. */
export function andThen(lib: Library, first: Change, next: (lib: Library) => Change): Change {
	const second = next(applyChange(lib, first));
	const merge = <R extends { id: string }>(a: R[] = [], b: R[] = []) => [...new Map([...a, ...b].map((r) => [r.id, r])).values()];
	return {
		folders: merge(first.folders, second.folders),
		bookmarks: merge(first.bookmarks, second.bookmarks),
		tags: merge(first.tags, second.tags),
		settings: merge(first.settings, second.settings)
	};
}

/** The folders a folder can go inside: every one but Unsorted, `moving` and what's inside them. */
export function folderPlaces(lib: Library, moving: readonly string[] = []): { id: string; label: string }[] {
	return folderOptions(lib, [UNSORTED_ID, ...moving]);
}

/**
 * Moves any folder inside Unsorted to the top level, at the end. Unsorted holds bookmarks only; folders could be made
 * inside it before that rule, so each device tidies them up when it opens the library.
 */
export function liftFromUnsorted(lib: Library, now: string): Change {
	let order = nextOrder(lib, null);
	const folders = [...lib.folders.values()]
		.filter((f) => !f.deleted && f.parentId === UNSORTED_ID)
		.sort((a, b) => a.order - b.order)
		.map((f) => checkFolder({ ...f, parentId: null, order: order++, updated: now }));
	return { folders, bookmarks: [] };
}

function nextOrder(lib: Library, parentId: string | null): number {
	return childFolders(lib, parentId).reduce((max, f) => Math.max(max, f.order + 1), 0);
}

function cleanName(name: string): string {
	const n = name.trim();
	if (!n) throw new Error('A folder needs a name.');
	return n;
}

/**
 * When a newly made Unsorted says it was last changed. Every device makes its own Unsorted when it has none, so it
 * carries this fixed early time rather than the moment it was made: then any real change to Unsorted, on any device,
 * is newer and wins in sync.
 */
export const UNSORTED_MADE = '2000-01-01T00:00:00.000Z';

/** The Unsorted folder, made when it is missing (a new library, or one whose Unsorted was never saved). */
export function ensureUnsorted(lib: Library): Change {
	if (liveFolder(lib, UNSORTED_ID)) return NO_CHANGE;
	const f = checkFolder({ format: FORMAT, id: UNSORTED_ID, name: 'Unsorted', parentId: null, order: 0, sort: 'date-desc', icon: null, updated: UNSORTED_MADE, trashed: null, deleted: null });
	return { folders: [f], bookmarks: [] };
}

export function addFolder(lib: Library, input: { name: string; parentId: string | null }, now: string, id: string): Change {
	if (input.parentId === UNSORTED_ID) throw new Error(UNSORTED_HOLDS);
	if (input.parentId !== null && !liveFolder(lib, input.parentId)) throw new Error('That folder no longer exists.');
	const f = checkFolder({
		format: FORMAT,
		id,
		name: cleanName(input.name),
		parentId: input.parentId,
		order: nextOrder(lib, input.parentId),
		sort: 'date-desc',
		icon: null,
		updated: now,
		trashed: null,
		deleted: null
	});
	return { folders: [f], bookmarks: [] };
}

const UNSORTED_HOLDS = 'Unsorted holds bookmarks only, not folders.';

/**
 * Checks that `id` can go inside `parentId` (null for the top level): it exists, isn't Unsorted, and isn't `id` or
 * inside it.
 */
function checkNewParent(lib: Library, id: string, parentId: string | null): void {
	if (parentId === null) return;
	if (parentId === UNSORTED_ID) throw new Error(UNSORTED_HOLDS);
	if (!liveFolder(lib, parentId)) throw new Error('The folder to move it into no longer exists.');
	if (parentId === id || descendants(lib, id).some((d) => d.id === parentId)) throw new Error("A folder can't go inside itself.");
}

/** Renames a folder and/or moves it inside another (null for the top level), at the end. A folder can't go inside itself. */
export function editFolder(lib: Library, id: string, input: { name?: string; parentId?: string | null }, now: string): Change {
	const f = liveFolder(lib, id);
	if (!f) throw new Error('That folder no longer exists.');
	if (id === UNSORTED_ID && input.name !== undefined && cleanName(input.name) !== f.name) throw new Error('Unsorted keeps its name: it\'s where new bookmarks go.');
	const parentId = input.parentId === undefined ? f.parentId : input.parentId;
	checkNewParent(lib, id, parentId);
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

/** Changes how a folder's bookmarks are listed. */
export function setSort(lib: Library, id: string, sort: Sort, now: string): Change {
	const f = liveFolder(lib, id);
	if (!f) throw new Error('That folder no longer exists.');
	if (f.sort === sort) return NO_CHANGE;
	return { folders: [checkFolder({ ...f, sort, updated: now })], bookmarks: [] };
}

/** Gives a folder its own icon, or the plain folder again (null). Unsorted keeps its icon. */
export function setFolderIcon(lib: Library, id: string, icon: FolderIcon | null, now: string): Change {
	const f = liveFolder(lib, id);
	if (!f) throw new Error('That folder no longer exists.');
	if (id === UNSORTED_ID) throw new Error('Unsorted keeps its icon.');
	if (sameIcon(f.icon, icon)) return NO_CHANGE;
	return { folders: [checkFolder({ ...f, icon, updated: now })], bookmarks: [] };
}

/**
 * Orders for `count` items put at `index` among siblings with these orders (sorted, the moved items left out): spread
 * evenly between their new neighbours, or running on from the end they go to. Null when the neighbours are too close
 * to fit them between, and the siblings have to be renumbered.
 */
export function ordersAt(orders: readonly number[], index: number, count = 1): number[] | null {
	const before = orders[index - 1];
	const after = orders[index];
	const run = (start: number, step: number) => Array.from({ length: count }, (_, i) => start + i * step);
	if (before === undefined && after === undefined) return run(0, 1);
	if (before === undefined) return run(after! - count, 1);
	if (after === undefined) return run(before + 1, 1);
	const step = (after - before) / (count + 1);
	const out = run(before + step, step);
	return out.every((o, i) => o > (i ? out[i - 1]! : before) && o < after) ? out : null;
}

/**
 * New orders when `ids` go to `index` among `siblings` (in order, the moved ones left out), keeping their order.
 * Normally only the moved items change; when there's no room between their neighbours, every sibling is renumbered
 * one apart from the first's order.
 */
function placeAt<R extends { id: string; order: number }>(siblings: readonly R[], ids: readonly string[], index: number): Map<string, number> {
	const at = Math.max(0, Math.min(index, siblings.length));
	const orders = ordersAt(
		siblings.map((s) => s.order),
		at,
		ids.length
	);
	if (orders) return new Map(ids.map((id, i) => [id, orders[i]!]));
	const all = siblings.map((s) => s.id);
	all.splice(at, 0, ...ids);
	const base = Math.floor(siblings[0]!.order);
	return new Map(all.map((sid, i) => [sid, base + i]));
}

/**
 * Moves folders to `index` among the folders inside `parentId` (null for the top level), counted without them, in
 * tree order (so without Unsorted). A folder inside another of them goes along with it rather than moving itself. Fails, changing
 * nothing, if any would go inside itself.
 */
export function placeFolders(lib: Library, ids: readonly string[], parentId: string | null, index: number, now: string): Change {
	const group = ids.length === 1 ? ids.filter((id) => liveFolder(lib, id)) : topmostFolders(lib, ids);
	if (!group.length) throw new Error('That folder no longer exists.');
	if (group.includes(UNSORTED_ID)) throw new Error("Unsorted stays where it is: it isn't in the folder tree.");
	for (const id of group) checkNewParent(lib, id, parentId);
	const moving = new Set(group);
	// In your own order: a top level listed by name keeps its order underneath, and a move to it goes by that.
	const siblings = childFolders(lib, parentId).filter((s) => s.id !== UNSORTED_ID && !moving.has(s.id));
	const folders = [...placeAt(siblings, group, index)].map(([id, order]) => {
		const rec = lib.folders.get(id)!;
		return checkFolder({ ...rec, order, ...(moving.has(id) ? { parentId } : {}), updated: now });
	});
	return { folders, bookmarks: [] };
}

/**
 * Moves bookmarks to `index` in a folder's manual order, counted without them, in the order given. The folder's own
 * sort doesn't change: the caller switches it to manual when the move should show.
 */
export function placeBookmarks(lib: Library, ids: readonly string[], folderId: string, index: number, now: string): Change {
	if (!liveFolder(lib, folderId)) throw new Error('That folder no longer exists.');
	const group = liveBookmarkIds(lib, ids);
	if (!group.length) throw new Error('That bookmark no longer exists.');
	const moving = new Set(group);
	const live = [...lib.bookmarks.values()].filter((s) => !moving.has(s.id) && !s.deleted && !s.trashed && homeOf(lib, s) === folderId);
	const bookmarks = [...placeAt(sortBookmarks(live, 'manual'), group, index)].map(([id, order]) => {
		const rec = lib.bookmarks.get(id)!;
		return checkBookmark({ ...rec, order, ...(moving.has(id) ? { folderId } : {}), updated: now });
	});
	return { folders: [], bookmarks };
}

/** What a folder holds, for the confirmation before it goes. */
export function folderContents(lib: Library, id: string): { folders: number; bookmarks: number } {
	const ids = [id, ...descendants(lib, id).map((f) => f.id)];
	return { folders: ids.length - 1, bookmarks: ids.reduce((n, f) => n + bookmarksIn(lib, f).length, 0) };
}

/** A folder and every record inside it at any depth, in Trash or not, leaving out tombstones. */
function withEverythingInside(lib: Library, id: string): Change {
	const folders: FolderRecord[] = [];
	const seen = new Set<string>();
	const visit = (f: FolderRecord) => {
		if (seen.has(f.id)) return;
		seen.add(f.id);
		folders.push(f);
		for (const c of lib.folders.values()) if (!c.deleted && parentOf(lib, c) === f.id) visit(c);
	};
	const root = existingFolder(lib, id);
	if (root) visit(root);
	const bookmarks = [...lib.bookmarks.values()].filter((b) => !b.deleted && seen.has(homeOf(lib, b)));
	return { folders, bookmarks };
}

/** Tombstones for these records, holding nothing of what they said. */
function tombstones(change: Change, now: string): Change {
	return {
		folders: change.folders.map((f) => erased({ ...f, updated: now, deleted: now })),
		bookmarks: change.bookmarks.map((b) => erased({ ...b, updated: now, deleted: now }))
	};
}

/** Deletes a folder for good, with every folder and bookmark inside it (in Trash or not). Unsorted can't be deleted. */
export function deleteFolder(lib: Library, id: string, now: string): Change {
	if (id === UNSORTED_ID) throw new Error("Unsorted can't be deleted: new bookmarks go there.");
	return tombstones(withEverythingInside(lib, id), now);
}

/** Deletes a bookmark for good. */
export function deleteBookmark(lib: Library, id: string, now: string): Change {
	const b = lib.bookmarks.get(id);
	if (!b || b.deleted) return NO_CHANGE;
	return tombstones({ folders: [], bookmarks: [b] }, now);
}

/** How long something stays in Trash before it's deleted for good. */
export const TRASH_DAYS = 30;

/** When something moved to Trash at `trashed` is deleted for good. */
export function trashEnds(trashed: string): string {
	return new Date(Date.parse(trashed) + TRASH_DAYS * 86_400_000).toISOString();
}

/** Moves a folder, with everything inside it, to Trash. Unsorted can't go. */
export function trashFolder(lib: Library, id: string, now: string): Change {
	if (id === UNSORTED_ID) throw new Error("Unsorted can't be moved to Trash: new bookmarks go there.");
	const f = liveFolder(lib, id);
	if (!f) return NO_CHANGE;
	return { folders: [checkFolder({ ...f, trashed: now, updated: now })], bookmarks: [] };
}

export function trashBookmark(lib: Library, id: string, now: string): Change {
	const b = lib.bookmarks.get(id);
	if (!b || b.deleted || bookmarkInTrash(lib, b)) return NO_CHANGE;
	return { folders: [], bookmarks: [checkBookmark({ ...b, trashed: now, updated: now })] };
}

/**
 * What Trash shows: the folders and bookmarks moved there that aren't inside another folder in Trash, most recently
 * trashed first. What's inside a trashed folder goes and comes back with it.
 */
export function trashContents(lib: Library): Change {
	const newest = (a: { trashed: string | null }, b: { trashed: string | null }) => b.trashed!.localeCompare(a.trashed!);
	const outsideTrash = (parent: string | null) => parent === null || !folderInTrash(lib, parent);
	const folders = [...lib.folders.values()].filter((f) => !f.deleted && f.trashed && outsideTrash(parentOf(lib, f))).sort(newest);
	const bookmarks = [...lib.bookmarks.values()].filter((b) => !b.deleted && b.trashed && outsideTrash(homeOf(lib, b))).sort(newest);
	return { folders, bookmarks };
}

/**
 * Takes a folder out of Trash, with what's inside it, back where it was. If the folder it was in is gone or in Trash,
 * it goes to the top level.
 */
export function restoreFolder(lib: Library, id: string, now: string): Change {
	const f = existingFolder(lib, id);
	if (!f?.trashed) return NO_CHANGE;
	const parent = parentOf(lib, f);
	const homeless = parent !== null && folderInTrash(lib, parent);
	const next = checkFolder({ ...f, trashed: null, ...(homeless ? { parentId: null, order: nextOrder(lib, null) } : {}), updated: now });
	return { folders: [next], bookmarks: [] };
}

/** Takes a bookmark out of Trash, back into its folder, or into Unsorted if that folder is gone or in Trash. */
export function restoreBookmark(lib: Library, id: string, now: string): Change {
	const b = lib.bookmarks.get(id);
	if (!b || b.deleted || !b.trashed) return NO_CHANGE;
	const homeless = folderInTrash(lib, homeOf(lib, b));
	const unsorted = homeless ? ensureUnsorted(lib) : NO_CHANGE;
	const next = checkBookmark({ ...b, trashed: null, ...(homeless ? { folderId: UNSORTED_ID } : {}), updated: now });
	return { folders: unsorted.folders, bookmarks: [next] };
}

/** Deletes for good everything Trash shows, with what's inside it. */
export function emptyTrash(lib: Library, now: string): Change {
	return purge(lib, trashContents(lib), now);
}

/**
 * Deletes these Trash entries (folders or bookmarks as Trash shows them) for good, with everything inside the folders
 * among them. Ids that aren't Trash entries are skipped. The change's size says what goes, for the confirmation.
 */
export function deleteFromTrash(lib: Library, ids: readonly string[], now: string): Change {
	const chosen = new Set(ids);
	const { folders, bookmarks } = trashContents(lib);
	return purge(lib, { folders: folders.filter((f) => chosen.has(f.id)), bookmarks: bookmarks.filter((b) => chosen.has(b.id)) }, now);
}

/** Deletes for good whatever has been in Trash for TRASH_DAYS or more. Any device does this when it opens the library. */
export function expireTrash(lib: Library, now: string): Change {
	const { folders, bookmarks } = trashContents(lib);
	const due = (r: { trashed: string | null }) => trashEnds(r.trashed!) <= now;
	return purge(lib, { folders: folders.filter(due), bookmarks: bookmarks.filter(due) }, now);
}

/** Tombstones for these Trash entries and everything inside the folders among them. */
function purge(lib: Library, entries: Change, now: string): Change {
	let out: Change = { folders: [], bookmarks: entries.bookmarks };
	for (const f of entries.folders) out = both(out, withEverythingInside(lib, f.id));
	return tombstones(out, now);
}

export interface BookmarkInput {
	url: string;
	pageTitle?: string;
	title?: string;
	notes?: string;
	folderId: string;
	/** The page's preview image address, or ''. */
	image?: string;
	/** The site's icon address, or ''. */
	icon?: string;
}

/** Adds https:// to an address typed without a scheme ("example.com"), then checks it. */
export function normalizeUrl(raw: string): string {
	const t = raw.trim();
	if (!t) throw new Error('A bookmark needs an address.');
	return checkUrl(/^[a-z][a-z0-9+.-]*:\/\//i.test(t) ? t : `https://${t}`);
}

/**
 * A bookmark not added yet, for the edit pane to fill in before `addBookmark`: empty, in this folder, with the id ''.
 * It's never saved, so it isn't checked.
 */
export function draftBookmark(folderId: string): BookmarkRecord {
	return { format: FORMAT, id: '', url: '', pageTitle: '', title: '', notes: '', folderId, tags: {}, order: 0, image: '', icon: '', created: '', updated: '', trashed: null, deleted: null };
}

export function addBookmark(lib: Library, input: BookmarkInput, now: string, id: string): Change {
	if (!liveFolder(lib, input.folderId)) throw new Error('That folder no longer exists.');
	const b = checkBookmark({
		format: FORMAT,
		id,
		url: normalizeUrl(input.url),
		pageTitle: input.pageTitle?.trim() ?? '',
		title: input.title?.trim() ?? '',
		notes: input.notes?.trim() ?? '',
		folderId: input.folderId,
		tags: {},
		order: startOrder(now),
		image: input.image ?? '',
		icon: input.icon ?? '',
		created: now,
		updated: now,
		trashed: null,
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
		notes: input.notes === undefined ? b.notes : input.notes.trim(),
		folderId: input.folderId ?? b.folderId,
		image: input.image ?? b.image,
		icon: input.icon ?? b.icon,
		updated: now
	});
	return { folders: [], bookmarks: [next] };
}

/** An address in one standard form, so `https://a.test` and `https://a.test/` count as the same page. */
export function sameUrlKey(url: string): string {
	try {
		return new URL(url).href;
	} catch {
		return url;
	}
}

/** The bookmark saved for this address, if there is one outside Trash. */
export function findByUrl(lib: Library, url: string): BookmarkRecord | undefined {
	const key = sameUrlKey(url);
	for (const b of lib.bookmarks.values()) if (!b.deleted && sameUrlKey(b.url) === key && !bookmarkInTrash(lib, b)) return b;
	return undefined;
}

/**
 * Saves the page someone is looking at (quick save, the right-click menu, the shortcut). A page already saved isn't
 * saved twice: `existing` is the bookmark it is saved as, and the change is empty. Saving to Unsorted makes it first
 * when it is missing.
 */
export function savePage(
	lib: Library,
	page: { url: string; title: string; image?: string; icon?: string },
	folderId: string,
	now: string,
	id: string
): { change: Change; existing?: BookmarkRecord } {
	const existing = findByUrl(lib, page.url);
	if (existing) return { change: NO_CHANGE, existing };
	const unsorted = folderId === UNSORTED_ID ? ensureUnsorted(lib) : NO_CHANGE;
	const added = addBookmark(applyChange(lib, unsorted), { url: page.url, pageTitle: page.title, folderId, image: page.image ?? '', icon: page.icon ?? '' }, now, id);
	return { change: { folders: unsorted.folders, bookmarks: added.bookmarks } };
}

/**
 * Several edits of one kind as one change, so a batch is one write and one sync. Each step sees the library as the
 * steps before it left it, and a record changed twice appears once, as it ended up.
 */
function each(lib: Library, ids: readonly string[], step: (l: Library, id: string) => Change): Change {
	let current = lib;
	const folders = new Map<string, FolderRecord>();
	const bookmarks = new Map<string, BookmarkRecord>();
	for (const id of ids) {
		const c = step(current, id);
		current = applyChange(current, c);
		for (const f of c.folders) folders.set(f.id, f);
		for (const b of c.bookmarks) bookmarks.set(b.id, b);
	}
	return { folders: [...folders.values()], bookmarks: [...bookmarks.values()] };
}

/**
 * The folders among `ids` that aren't inside another of them, in tree order: what a batch acts on, since a folder's
 * contents go along with it. Unsorted and folders that are gone or in Trash are left out.
 */
export function topmostFolders(lib: Library, ids: Iterable<string>): string[] {
	const chosen = new Set(ids);
	const inside = (f: FolderRecord) => {
		for (let p = parentOf(lib, f); p !== null; p = parentOf(lib, lib.folders.get(p)!)) if (chosen.has(p)) return true;
		return false;
	};
	return folderOptions(lib)
		.map((o) => lib.folders.get(o.id)!)
		.filter((f) => chosen.has(f.id) && f.id !== UNSORTED_ID && !inside(f))
		.map((f) => f.id);
}

/** Moves folders to Trash, each with everything inside it. */
export function trashFolders(lib: Library, ids: readonly string[], now: string): Change {
	return each(lib, topmostFolders(lib, ids), (l, id) => trashFolder(l, id, now));
}

export function restoreFolders(lib: Library, ids: readonly string[], now: string): Change {
	return each(lib, ids, (l, id) => restoreFolder(l, id, now));
}

/**
 * Moves folders inside `parentId` (null for the top level), at its end in their tree order. Fails, changing nothing,
 * if any would go inside itself.
 */
export function moveFolders(lib: Library, ids: readonly string[], parentId: string | null, now: string): Change {
	return each(lib, topmostFolders(lib, ids), (l, id) => (parentOf(l, l.folders.get(id)!) === parentId ? NO_CHANGE : editFolder(l, id, { parentId }, now)));
}

/** The live bookmarks among `ids`, in the order given. */
function liveBookmarkIds(lib: Library, ids: readonly string[]): string[] {
	return ids.filter((id) => {
		const b = lib.bookmarks.get(id);
		return b && !b.deleted && !bookmarkInTrash(lib, b);
	});
}

export function trashBookmarks(lib: Library, ids: readonly string[], now: string): Change {
	return each(lib, liveBookmarkIds(lib, ids), (l, id) => trashBookmark(l, id, now));
}

export function restoreBookmarks(lib: Library, ids: readonly string[], now: string): Change {
	return each(lib, ids, (l, id) => restoreBookmark(l, id, now));
}

/** Moves bookmarks into a folder. Each keeps its place in the order, so newest first stays true there too. */
export function moveBookmarks(lib: Library, ids: readonly string[], folderId: string, now: string): Change {
	if (!liveFolder(lib, folderId)) throw new Error('The folder to move them into no longer exists.');
	return each(lib, liveBookmarkIds(lib, ids), (l, id) => (homeOf(l, l.bookmarks.get(id)!) === folderId ? NO_CHANGE : editBookmark(l, id, { folderId }, now)));
}

/**
 * Undoes a move: puts the folders or bookmarks `ids` back where `before`, the library as it was, had them, in their old
 * order. Other edits made since are kept, and what has left `into` (null for the top level) since stays where it is.
 */
export function moveBack(lib: Library, before: Library, ids: readonly string[], into: string | null, now: string): Change {
	const gone = 'The folder they were in no longer exists.';
	return each(lib, ids, (l, id) => {
		const folder = liveFolder(l, id);
		const oldFolder = before.folders.get(id);
		if (folder && oldFolder) {
			const parentId = parentOf(before, oldFolder);
			if (parentOf(l, folder) !== into || parentId === into) return NO_CHANGE;
			if (parentId !== null && !liveFolder(l, parentId)) throw new Error(gone);
			checkNewParent(l, id, parentId);
			return { folders: [checkFolder({ ...folder, parentId, order: oldFolder.order, updated: now })], bookmarks: [] };
		}
		const bookmark = l.bookmarks.get(id);
		const oldBookmark = before.bookmarks.get(id);
		if (!bookmark || !oldBookmark || bookmark.deleted || bookmarkInTrash(l, bookmark)) return NO_CHANGE;
		const folderId = homeOf(before, oldBookmark);
		if (homeOf(l, bookmark) !== into || folderId === into) return NO_CHANGE;
		if (!liveFolder(l, folderId)) throw new Error(gone);
		return { folders: [], bookmarks: [checkBookmark({ ...bookmark, folderId, order: oldBookmark.order, updated: now })] };
	});
}

/**
 * What was read from bookmarks' pages, as one change: an image or icon where the bookmark has none, and the page's title where
 * it has none. What a bookmark already has is kept, and a bookmark that went is left alone.
 */
export function fillFromPages(lib: Library, found: ReadonlyMap<string, { image: string; icon: string; title: string }>, now: string): Change {
	return each(lib, [...found.keys()], (l, id) => {
		const b = l.bookmarks.get(id);
		const page = found.get(id);
		if (!b || b.deleted || !page) return NO_CHANGE;
		const input = {
			...(!b.image && page.image ? { image: page.image } : {}),
			...(!b.icon && page.icon ? { icon: page.icon } : {}),
			...(!b.pageTitle && page.title ? { pageTitle: page.title } : {})
		};
		return Object.keys(input).length ? editBookmark(l, id, input, now) : NO_CHANGE;
	});
}

const byTagName = (a: TagRecord, b: TagRecord) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }) || a.id.localeCompare(b.id);

/** Every tag that isn't deleted, by name. */
export function liveTags(lib: Library): TagRecord[] {
	return [...lib.tags.values()].filter((t) => !t.deleted).sort(byTagName);
}

/** A tag that isn't deleted, or undefined. */
export function liveTag(lib: Library, id: string): TagRecord | undefined {
	const t = lib.tags.get(id);
	return t && !t.deleted ? t : undefined;
}

/** The tag with this name (ignoring case and extra spaces), if there is one. */
export function findTag(lib: Library, name: string): TagRecord | undefined {
	const key = tagKey(name);
	for (const t of lib.tags.values()) if (!t.deleted && tagKey(t.name) === key) return t;
	return undefined;
}

/** A bookmark's tags, in the order they were put on it (by name when put on together). */
export function tagsOf(lib: Library, b: BookmarkRecord): TagRecord[] {
	return tagIdsOn(b, lib.tags)
		.map((id) => lib.tags.get(id)!)
		.sort((x, y) => b.tags[x.id]!.at.localeCompare(b.tags[y.id]!.at) || byTagName(x, y));
}

/**
 * Live tags, the most recently put on a bookmark outside Trash first; then those with the most bookmarks, then by
 * name. Tags on no bookmark come last.
 */
export function recentTags(lib: Library): TagRecord[] {
	const last = new Map<string, string>();
	for (const b of lib.bookmarks.values()) {
		if (b.deleted || bookmarkInTrash(lib, b)) continue;
		for (const [id, mark] of Object.entries(b.tags)) if (mark.on && mark.at > (last.get(id) ?? '')) last.set(id, mark.at);
	}
	const counts = tagCounts(lib);
	return liveTags(lib).sort((x, y) => (last.get(y.id) ?? '').localeCompare(last.get(x.id) ?? '') || (counts.get(y.id) ?? 0) - (counts.get(x.id) ?? 0));
}

/** The most tags, besides a bookmark's own, listed without sorting them into recent and all. */
const SHORT_TAG_LIST = 8;
/** How many recent tags come before all the others in a longer list. */
const RECENT_TAGS = 5;

/** Tags listed together in the tag chooser, under a heading or none. */
export interface TagGroup {
	heading: 'On this bookmark' | 'Recent tags' | 'All tags' | null;
	tags: TagRecord[];
}

/**
 * Every tag, in the groups the tag chooser lists them in when it opens: the bookmark's own, in the order they were
 * put on; then the others by last use; or, when there are too many for a short list, the five used last and then the
 * rest by name. No tag is listed twice. Empty groups are left out.
 */
export function tagChooserGroups(lib: Library, b: BookmarkRecord): TagGroup[] {
	const own = tagsOf(lib, b);
	const free = recentTags(lib).filter((t) => !b.tags[t.id]?.on);
	const groups: TagGroup[] = [{ heading: 'On this bookmark', tags: own }, ...recentThenAll(free)];
	return groups.filter((g) => g.tags.length > 0);
}

/** The tags `tagId` can merge into, grouped as the tag chooser groups those not on the bookmark. */
export function mergeTagGroups(lib: Library, tagId: string): TagGroup[] {
	return recentThenAll(recentTags(lib).filter((t) => t.id !== tagId)).filter((g) => g.tags.length > 0);
}

/** Tags given by last use: all of them as recent when they make a short list, else the last few and then the rest by name. */
function recentThenAll(tags: TagRecord[]): TagGroup[] {
	const recent = tags.length <= SHORT_TAG_LIST ? tags : tags.slice(0, RECENT_TAGS);
	return [
		{ heading: 'Recent tags', tags: recent },
		{ heading: 'All tags', tags: tags.slice(recent.length).sort(byTagName) }
	];
}

/** Every tag whose name contains the text (ignoring case), by name. */
export function tagsMatching(lib: Library, query: string): TagRecord[] {
	const key = tagKey(query);
	return liveTags(lib).filter((t) => tagKey(t.name).includes(key));
}

/** How many bookmarks outside Trash have each tag, by tag id. */
export function tagCounts(lib: Library): Map<string, number> {
	const out = new Map<string, number>();
	for (const b of lib.bookmarks.values()) {
		if (b.deleted || bookmarkInTrash(lib, b)) continue;
		for (const [id, mark] of Object.entries(b.tags)) if (mark.on) out.set(id, (out.get(id) ?? 0) + 1);
	}
	return out;
}

/** Every bookmark with this tag that isn't deleted or in Trash, whatever its folder, in the given sort. */
export function bookmarksTagged(lib: Library, tagId: string, sort: Sort): BookmarkRecord[] {
	if (!liveTag(lib, tagId)) return [];
	return sortBookmarks(
		[...lib.bookmarks.values()].filter((b) => b.tags[tagId]?.on && !b.deleted && !bookmarkInTrash(lib, b)),
		sort
	);
}

/** The tag with this name, made when there is none: its id, and the change that makes it (empty when it exists). */
export function ensureTag(lib: Library, name: string, now: string): { id: string; change: Change } {
	const clean = cleanTagName(name);
	const problem = tagNameProblem(clean);
	if (problem) throw new Error(problem);
	const found = findTag(lib, clean);
	if (found) return { id: found.id, change: NO_CHANGE };
	const tag = checkTag({ format: FORMAT, id: newTagId(clean, (id) => lib.tags.has(id)), name: clean, updated: now, deleted: null });
	return { id: tag.id, change: { folders: [], bookmarks: [], tags: [tag] } };
}

/** Puts a tag on bookmarks or takes it off; ones that already have it that way, or that are gone, are left alone. */
function markBookmarks(lib: Library, ids: readonly string[], tagId: string, on: boolean, now: string): BookmarkRecord[] {
	const out: BookmarkRecord[] = [];
	for (const id of liveBookmarkIds(lib, ids)) {
		const b = lib.bookmarks.get(id)!;
		if (!!b.tags[tagId]?.on === on) continue;
		out.push(checkBookmark({ ...b, tags: { ...b.tags, [tagId]: { on, at: now } }, updated: now }));
	}
	return out;
}

/** Tags bookmarks with the tag of this name, making the tag when there is none yet. */
export function tagBookmarks(lib: Library, ids: readonly string[], name: string, now: string): Change {
	if (!liveBookmarkIds(lib, ids).length) throw new Error('That bookmark no longer exists.');
	const { id, change } = ensureTag(lib, name, now);
	return { folders: [], bookmarks: markBookmarks(lib, ids, id, true, now), tags: change.tags ?? [] };
}

/** Takes a tag off bookmarks. */
export function untagBookmarks(lib: Library, ids: readonly string[], tagId: string, now: string): Change {
	return { folders: [], bookmarks: markBookmarks(lib, ids, tagId, false, now) };
}

/** Renames a tag: one record, however many bookmarks have it. */
export function renameTag(lib: Library, id: string, name: string, now: string): Change {
	const t = liveTag(lib, id);
	if (!t) throw new Error('That tag no longer exists.');
	const clean = cleanTagName(name);
	const problem = tagNameProblem(clean);
	if (problem) throw new Error(problem);
	const other = findTag(lib, clean);
	if (other && other.id !== id) throw new Error(`There's already a tag called “${other.name}”.`);
	if (clean === t.name) return NO_CHANGE;
	return { folders: [], bookmarks: [], tags: [checkTag({ ...t, name: clean, updated: now })] };
}

/**
 * Deletes a tag for good. Only the tag changes: bookmarks ignore tags that are deleted, so it's gone from all of them
 * in one synced change. A tag made later with the same name is a new one, so it doesn't come back on them.
 */
export function deleteTag(lib: Library, id: string, now: string): Change {
	const t = liveTag(lib, id);
	if (!t) return NO_CHANGE;
	return { folders: [], bookmarks: [], tags: [erased({ ...t, updated: now, deleted: now })] };
}

/** Makes a tag that's on no bookmark yet. Refuses a name another tag has. */
export function createTag(lib: Library, name: string, now: string): Change {
	const found = findTag(lib, name);
	if (found) throw new Error(`There's already a tag called “${found.name}”.`);
	return ensureTag(lib, name, now).change;
}

/** Live tags on no bookmark outside Trash, by name. */
export function unusedTags(lib: Library): TagRecord[] {
	const counts = tagCounts(lib);
	return liveTags(lib).filter((t) => !counts.get(t.id));
}

/** Deletes several tags for good, as `deleteTag` does each; ones already gone are left alone. */
export function deleteTags(lib: Library, ids: readonly string[], now: string): Change {
	return { folders: [], bookmarks: [], tags: ids.flatMap((id) => deleteTag(lib, id, now).tags ?? []) };
}

/**
 * Merges the tag `fromId` into `intoId`: every bookmark with the first, in Trash too, gets the second (once) and loses
 * the first, then the first is deleted. One change, so it syncs as one edit.
 */
export function mergeTags(lib: Library, fromId: string, intoId: string, now: string): Change {
	if (fromId === intoId) throw new Error("A tag can't be merged into itself.");
	const from = liveTag(lib, fromId);
	const into = liveTag(lib, intoId);
	if (!from || !into) throw new Error('One of the tags no longer exists. Nothing was changed.');
	const bookmarks: BookmarkRecord[] = [];
	for (const b of lib.bookmarks.values()) {
		if (b.deleted || !b.tags[fromId]?.on) continue;
		const tags = { ...b.tags, [fromId]: { on: false, at: now }, ...(b.tags[intoId]?.on ? {} : { [intoId]: { on: true, at: now } }) };
		bookmarks.push(checkBookmark({ ...b, tags, updated: now }));
	}
	return { folders: [], bookmarks, tags: deleteTag(lib, fromId, now).tags };
}
