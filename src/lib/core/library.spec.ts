import { describe, expect, it } from 'vitest';
import {
	folderPlaces,
	setTopFolderSort,
	topFolderSort,
	topToManual,
	andThen,
	folderGroups,
	treeFolders,
	liftFromUnsorted,
	fillFromPages,
	moveBack,
	moveBookmarks,
	moveFolders,
	restoreBookmarks,
	restoreFolders,
	topmostFolders,
	trashBookmarks,
	trashFolders,
	addBookmark,
	draftBookmark,
	allBookmarks,
	addFolder,
	applyChange,
	bookmarkInTrash,
	bookmarksIn,
	childFolders,
	deleteFromTrash,
	emptyTrash,
	expireTrash,
	folderInTrash,
	liveFolder,
	placeBookmarks,
	placeFolders,
	ordersAt,
	restoreBookmark,
	restoreFolder,
	setSort,
	trashBookmark,
	trashContents,
	trashFolder,
	deleteBookmark,
	deleteFolder,
	editBookmark,
	editFolder,
	emptyLibrary,
	ensureUnsorted,
	folderContents,
	folderOptions,
	fitPath,
	folderPath,
	normalizeUrl,
	findByUrl,
	savePage,
	bookmarksTagged,
	createTag,
	deleteTag,
	deleteTags,
	findTag,
	mergeTags,
	unusedTags,
	liveTags,
	renameTag,
	tagBookmarks,
	recentTags,
	mergeTagGroups,
	tagChooserGroups,
	tagsMatching,
	tagCounts,
	tagsOf,
	untagBookmarks,
	type Change,
	type Library
} from '#lib/core/library.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';

const T1 = '2026-12-17T12:00:00.000Z';
const T2 = '2026-12-17T13:00:00.000Z';

/** Applies edits in turn, each made against the library as the previous one left it. */
function build(...edits: ((lib: Library) => Change)[]): Library {
	return edits.reduce((lib, edit) => applyChange(lib, edit(lib)), emptyLibrary());
}

const base = () =>
	build(
		(l) => ensureUnsorted(l),
		(l) => addFolder(l, { name: 'Work', parentId: null }, T1, 'work'),
		(l) => addFolder(l, { name: 'Clients', parentId: 'work' }, T1, 'clients'),
		(l) => addFolder(l, { name: 'Home', parentId: null }, T1, 'home'),
		(l) => addBookmark(l, { url: 'https://a.test/', pageTitle: 'A', folderId: 'clients' }, T1, 'a'),
		(l) => addBookmark(l, { url: 'b.test', folderId: 'work' }, T2, 'b')
	);

describe('fitPath', () => {
	const names = ['Development', 'Frontend', 'Svelte'];
	const upTo = (n: number) => (text: string) => text.length <= n;

	it('shows the whole path when it fits', () => {
		expect(fitPath(names, upTo(40))).toBe('Development / Frontend / Svelte');
		expect(fitPath(['Recipes'], upTo(3))).toBe('Recipes');
		expect(fitPath([], upTo(3))).toBe('');
	});

	it('drops the outer folders first, and only as many as it must', () => {
		expect(fitPath(names, upTo(25))).toBe('… / Frontend / Svelte');
		expect(fitPath(names, upTo(15))).toBe('… / Svelte');
	});

	it('keeps the folder itself even when it is too long', () => {
		expect(fitPath(names, upTo(2))).toBe('… / Svelte');
	});
});

describe('Unsorted holds bookmarks only', () => {
	it('refuses folders inside it', () => {
		const lib = base();
		expect(() => addFolder(lib, { name: 'X', parentId: UNSORTED_ID }, T2, 'x')).toThrow(/bookmarks only/);
		expect(() => editFolder(lib, 'home', { parentId: UNSORTED_ID }, T2)).toThrow(/bookmarks only/);
		expect(folderPlaces(lib, ['work']).map((o) => o.id)).toEqual(['home']);
	});

	it("isn't one of the tree's folders, and doesn't move", () => {
		const lib = base();
		expect(ids(treeFolders(lib, null))).not.toContain(UNSORTED_ID);
		expect(() => placeFolders(lib, [UNSORTED_ID], null, 1, T2)).toThrow(/stays where it is/);
	});

	it('keeps its name', () => {
		const lib = base();
		expect(() => editFolder(lib, UNSORTED_ID, { name: 'Inbox' }, T2)).toThrow(/keeps its name/);
	});

	it('lifts folders made inside it before the rule to the top level', () => {
		let lib = base();
		const old = { ...lib.folders.get('home')!, parentId: UNSORTED_ID };
		lib = applyChange(lib, { folders: [old], bookmarks: [] });
		const change = liftFromUnsorted(lib, T3);
		expect(change.folders.map((f) => [f.id, f.parentId, f.updated])).toEqual([['home', null, T3]]);
		expect(liftFromUnsorted(applyChange(lib, change), T3).folders).toEqual([]);
	});
});

describe('folders', () => {
	it('makes Unsorted once, and lists folders in order', () => {
		const lib = base();
		expect(ensureUnsorted(lib).folders).toEqual([]);
		expect(childFolders(lib, null).map((f) => f.id)).toEqual([UNSORTED_ID, 'work', 'home']);
		expect(childFolders(lib, 'work').map((f) => f.id)).toEqual(['clients']);
		expect(folderPath(lib, 'clients')).toBe('Work / Clients');
	});

	it('trims names and refuses empty ones', () => {
		expect(addFolder(base(), { name: '  Recipes ', parentId: null }, T1, 'r').folders[0]?.name).toBe('Recipes');
		expect(() => addFolder(base(), { name: ' ', parentId: null }, T1, 'r')).toThrow(/needs a name/);
	});

	it('moves a folder to the end of its new parent, but never inside itself', () => {
		const lib = base();
		const moved = editFolder(lib, 'home', { parentId: 'work' }, T2).folders[0];
		expect(moved).toMatchObject({ parentId: 'work', order: 1, updated: T2 });
		expect(() => editFolder(lib, 'work', { parentId: 'clients' }, T2)).toThrow(/inside itself/);
		expect(() => editFolder(lib, 'work', { parentId: 'work' }, T2)).toThrow(/inside itself/);
	});

	it('deletes a folder with everything inside it, as tombstones', () => {
		const lib = base();
		expect(folderContents(lib, 'work')).toEqual({ folders: 1, bookmarks: 2 });
		const change = deleteFolder(lib, 'work', T2);
		expect(change.folders.map((f) => [f.id, f.deleted])).toEqual([['work', T2], ['clients', T2]]);
		expect(change.bookmarks.map((b) => b.id).sort()).toEqual(['a', 'b']);
		const after = applyChange(lib, change);
		expect(childFolders(after, null).map((f) => f.id)).toEqual([UNSORTED_ID, 'home']);
		expect(after.bookmarks.get('a')?.deleted).toBe(T2);
	});

	it('refuses to delete Unsorted', () => {
		expect(() => deleteFolder(base(), UNSORTED_ID, T2)).toThrow(/can't be deleted/);
	});

	it('shows a folder whose parent is gone at the top level, and its bookmarks in Unsorted when it is gone', () => {
		const lib = base();
		const orphaned = applyChange(lib, { folders: [{ ...lib.folders.get('work')!, deleted: T2 }], bookmarks: [] });
		expect(childFolders(orphaned, null).map((f) => f.id)).toContain('clients');
		expect(bookmarksIn(orphaned, UNSORTED_ID).map((b) => b.id)).toEqual(['b']);
	});
});

describe('bookmarks', () => {
	it('adds https:// to a bare address, and refuses an empty one', () => {
		expect(base().bookmarks.get('b')?.url).toBe('https://b.test');
		expect(normalizeUrl('localhost:5210/x')).toBe('https://localhost:5210/x');
		expect(() => normalizeUrl(' ')).toThrow(/needs an address/);
		expect(() => normalizeUrl('ftp://x.test')).toThrow(/Only http and https/);
	});

	it('starts a new bookmark as an empty draft in its folder, which adds once it has an address', () => {
		const draft = draftBookmark('work');
		expect(draft).toMatchObject({ id: '', url: '', title: '', notes: '', folderId: 'work', tags: {} });
		const added = addBookmark(base(), { ...draft, url: 'c.test', title: 'Mine' }, T2, 'c').bookmarks[0];
		expect(added).toMatchObject({ id: 'c', url: 'https://c.test', title: 'Mine', folderId: 'work', created: T2 });
	});

	it('lists a folder newest first', () => {
		const lib = applyChange(base(), addBookmark(base(), { url: 'https://c.test', folderId: 'work' }, T1, 'c'));
		expect(bookmarksIn(lib, 'work').map((b) => b.id)).toEqual(['b', 'c']);
	});

	it('edits your title, notes and folder, keeping what is not given', () => {
		const b = editBookmark(base(), 'a', { title: ' Mine ', notes: 'notes', folderId: 'home' }, T2).bookmarks[0];
		expect(b).toMatchObject({ title: 'Mine', notes: 'notes', folderId: 'home', pageTitle: 'A', url: 'https://a.test/', created: T1, updated: T2 });
		expect(() => editBookmark(base(), 'a', { folderId: 'nope' }, T2)).toThrow(/no longer exists/);
	});

	it('deletes as a tombstone, once', () => {
		const lib = base();
		const del = deleteBookmark(lib, 'a', T2);
		expect(del.bookmarks[0]).toMatchObject({ id: 'a', deleted: T2, updated: T2 });
		expect(deleteBookmark(applyChange(lib, del), 'a', T2).bookmarks).toEqual([]);
		expect(() => editBookmark(applyChange(lib, del), 'a', { title: 'x' }, T2)).toThrow(/no longer exists/);
	});
});

describe('folderOptions', () => {
	it('lists folders in tree order with their paths, leaving out a folder and what is inside it', () => {
		expect(folderOptions(base()).map((o) => o.label)).toEqual(['Unsorted', 'Work', 'Work / Clients', 'Home']);
		expect(folderOptions(base(), ['work']).map((o) => o.id)).toEqual([UNSORTED_ID, 'home']);
		expect(folderOptions(base(), ['clients', 'home']).map((o) => o.id)).toEqual([UNSORTED_ID, 'work']);
	});
});

describe('savePage', () => {
	it('saves a page with its title as the page title, making Unsorted when it is missing', () => {
		const { change, existing } = savePage(emptyLibrary(), { url: 'https://a.test', title: 'A page' }, UNSORTED_ID, T1, 'x');
		expect(existing).toBeUndefined();
		expect(change.folders.map((f) => f.id)).toEqual([UNSORTED_ID]);
		expect(change.bookmarks[0]).toMatchObject({ id: 'x', url: 'https://a.test', pageTitle: 'A page', title: '', folderId: UNSORTED_ID });
	});

	it('does not save a page twice, whatever the trailing slash', () => {
		const lib = base();
		const { change, existing } = savePage(lib, { url: 'https://a.test', title: 'Again' }, UNSORTED_ID, T2, 'y');
		expect(existing?.id).toBe('a');
		expect(change).toEqual({ folders: [], bookmarks: [] });
		expect(findByUrl(lib, 'https://b.test/')?.id).toBe('b');
	});

	it('saves again once the old bookmark is deleted', () => {
		const lib = applyChange(base(), deleteBookmark(base(), 'a', T2));
		expect(findByUrl(lib, 'https://a.test/')).toBeUndefined();
		expect(savePage(lib, { url: 'https://a.test/', title: '' }, 'home', T2, 'z').change.bookmarks).toHaveLength(1);
	});

	it('refuses pages that are not on the web', () => {
		expect(() => savePage(base(), { url: 'chrome://extensions/', title: 'Extensions' }, UNSORTED_ID, T2, 'z')).toThrow(/Only http and https/);
	});
});

const T3 = '2026-12-17T14:00:00.000Z';
const ids = (list: { id: string }[]) => list.map((r) => r.id);

describe('sort', () => {
	const named = () =>
		build(
			(l) => ensureUnsorted(l),
			(l) => addBookmark(l, { url: 'https://1.test/', pageTitle: 'banana 10', folderId: UNSORTED_ID }, T1, 'x'),
			(l) => addBookmark(l, { url: 'https://2.test/', pageTitle: 'Apple', folderId: UNSORTED_ID }, T2, 'y'),
			(l) => addBookmark(l, { url: 'https://3.test/', pageTitle: 'banana 9', folderId: UNSORTED_ID }, T3, 'z')
		);

	it('lists a folder by its own sort: date either way, or name in natural order', () => {
		const lib = named();
		expect(ids(bookmarksIn(lib, UNSORTED_ID))).toEqual(['z', 'y', 'x']);
		const sorted = (sort: Parameters<typeof setSort>[2]) => ids(bookmarksIn(applyChange(lib, setSort(lib, UNSORTED_ID, sort, T3)), UNSORTED_ID));
		expect(sorted('date-asc')).toEqual(['x', 'y', 'z']);
		expect(sorted('name-asc')).toEqual(['y', 'z', 'x']);
		expect(sorted('name-desc')).toEqual(['x', 'z', 'y']);
	});

	it('starts manual order newest first, so switching to manual changes nothing', () => {
		const lib = named();
		expect(ids(bookmarksIn(applyChange(lib, setSort(lib, UNSORTED_ID, 'manual', T3)), UNSORTED_ID))).toEqual(['z', 'y', 'x']);
	});

	it('makes no change when the sort is already the one chosen', () => {
		expect(setSort(named(), UNSORTED_ID, 'date-desc', T3)).toEqual({ folders: [], bookmarks: [] });
	});
});

describe('allBookmarks', () => {
	const lib = () =>
		[
			(l: Library) => addBookmark(l, { url: 'https://c.test/', pageTitle: 'C', folderId: 'home' }, T3, 'c'),
			(l: Library) => addBookmark(l, { url: 'https://d.test/', pageTitle: 'D', folderId: UNSORTED_ID }, '2026-12-17T15:00:00.000Z', 'd'),
			(l: Library) => addBookmark(l, { url: 'https://e.test/', pageTitle: 'E', folderId: 'home' }, '2026-12-17T16:00:00.000Z', 'e')
		].reduce((l, edit) => applyChange(l, edit(l)), base());

	it("lists every folder's bookmarks in the given sort", () => {
		expect(ids(allBookmarks(lib(), 'date-asc'))).toEqual(['a', 'b', 'c', 'd', 'e']);
		expect(ids(allBookmarks(lib(), 'name-desc'))).toEqual(['b', 'e', 'd', 'c', 'a']); // b has no title: its address, https://b.test/, is what sorts
	});

	it('leaves out bookmarks that are trashed, deleted, or in a trashed folder', () => {
		let l = lib();
		l = applyChange(l, trashBookmark(l, 'c', T3));
		l = applyChange(l, deleteBookmark(l, 'd', T3));
		l = applyChange(l, trashFolder(l, 'clients', T3));
		expect(ids(allBookmarks(l, 'date-desc'))).toEqual(['e', 'b']);
	});
});

describe('top-level folder sort', () => {
	const names = (l: Library, parent: string | null = null) => treeFolders(l, parent).map((f) => f.name);
	const lib = () =>
		build(
			(l) => ensureUnsorted(l),
			(l) => addFolder(l, { name: 'web', parentId: null }, T1, 'w'),
			(l) => addFolder(l, { name: 'Apps', parentId: null }, T1, 'a'),
			(l) => addFolder(l, { name: 'Recipes 10', parentId: null }, T1, 'r10'),
			(l) => addFolder(l, { name: 'Recipes 9', parentId: null }, T1, 'r9'),
			(l) => addFolder(l, { name: 'Zed', parentId: 'w' }, T1, 'z'),
			(l) => addFolder(l, { name: 'Alpha', parentId: 'w' }, T1, 'al')
		);

	it('is manual until set, in the order the folders were placed', () => {
		expect(topFolderSort(lib())).toBe('manual');
		expect(names(lib())).toEqual(['web', 'Apps', 'Recipes 10', 'Recipes 9']);
	});

	it('lists the top level by name either way, ignoring case and reading numbers as numbers', () => {
		const asc = applyChange(lib(), setTopFolderSort(lib(), 'name-asc', T2));
		expect(names(asc)).toEqual(['Apps', 'Recipes 9', 'Recipes 10', 'web']);
		const desc = applyChange(asc, setTopFolderSort(asc, 'name-desc', T3));
		expect(names(desc)).toEqual(['web', 'Recipes 10', 'Recipes 9', 'Apps']);
	});

	it('leaves folders inside others in their own order', () => {
		const asc = applyChange(lib(), setTopFolderSort(lib(), 'name-asc', T2));
		expect(names(asc, 'w')).toEqual(['Zed', 'Alpha']);
	});

	it('switches to your own order from the order shown, then reorders from there', () => {
		const asc = applyChange(lib(), setTopFolderSort(lib(), 'name-asc', T2));
		expect(topToManual(lib(), T3)).toEqual({ folders: [], bookmarks: [] });
		const change = andThen(asc, topToManual(asc, T3), (l) => placeFolders(l, ['w'], null, 0, T3));
		const after = applyChange(asc, change);
		expect(topFolderSort(after)).toBe('manual');
		expect(names(after)).toEqual(['web', 'Apps', 'Recipes 9', 'Recipes 10']);
		expect(new Set(change.folders.map((f) => f.id)).size).toBe(change.folders.length);
	});

	it('moves a folder to the end of the top level by your own order while it is listed by name', () => {
		const asc = applyChange(lib(), setTopFolderSort(lib(), 'name-asc', T2));
		const after = applyChange(asc, placeFolders(asc, ['z'], null, Number.MAX_SAFE_INTEGER, T3));
		expect(topFolderSort(after)).toBe('name-asc');
		const manual = applyChange(after, setTopFolderSort(after, 'manual', T3));
		expect(names(manual)).toEqual(['web', 'Apps', 'Recipes 10', 'Recipes 9', 'Zed']);
	});

	it('saves one settings record, and nothing when the sort is already set', () => {
		const change = setTopFolderSort(lib(), 'name-asc', T2);
		expect(change.settings).toEqual([{ format: 7, id: 'settings', topFolderSort: 'name-asc', updated: T2 }]);
		expect(setTopFolderSort(lib(), 'manual', T2)).toEqual({ folders: [], bookmarks: [] });
	});
});

describe('moving', () => {
	it('puts an item halfway between its new neighbours, or one past an end', () => {
		expect(ordersAt([], 0)).toEqual([0]);
		expect(ordersAt([1, 2], 0)).toEqual([0]);
		expect(ordersAt([1, 2], 2)).toEqual([3]);
		expect(ordersAt([1, 2], 1)).toEqual([1.5]);
		expect(ordersAt([1, 1], 1)).toBeNull();
		expect(ordersAt([1, 2], 0, 2)).toEqual([-1, 0]);
		expect(ordersAt([1, 2], 2, 2)).toEqual([3, 4]);
		expect(ordersAt([1, 4], 1, 2)).toEqual([2, 3]);
	});

	it('changes only the moved bookmark when there is room', () => {
		let lib = build(
			(l) => ensureUnsorted(l),
			(l) => addBookmark(l, { url: 'https://1.test/', folderId: UNSORTED_ID }, T1, 'x'),
			(l) => addBookmark(l, { url: 'https://2.test/', folderId: UNSORTED_ID }, T2, 'y'),
			(l) => addBookmark(l, { url: 'https://3.test/', folderId: UNSORTED_ID }, T3, 'z'),
			(l) => setSort(l, UNSORTED_ID, 'manual', T3)
		);
		const change = placeBookmarks(lib, ['z'], UNSORTED_ID, 2, T3);
		expect(ids(change.bookmarks)).toEqual(['z']);
		lib = applyChange(lib, change);
		expect(ids(bookmarksIn(lib, UNSORTED_ID))).toEqual(['y', 'x', 'z']);
	});

	it('renumbers the folder when neighbours are too close to split', () => {
		let lib = build(
			(l) => ensureUnsorted(l),
			(l) => addBookmark(l, { url: 'https://1.test/', folderId: UNSORTED_ID }, T1, 'x'),
			(l) => addBookmark(l, { url: 'https://2.test/', folderId: UNSORTED_ID }, T2, 'y'),
			(l) => addBookmark(l, { url: 'https://3.test/', folderId: UNSORTED_ID }, T3, 'z'),
			(l) => setSort(l, UNSORTED_ID, 'manual', T3)
		);
		const y = lib.bookmarks.get('y')!;
		lib = applyChange(lib, { folders: [], bookmarks: [{ ...lib.bookmarks.get('x')!, order: y.order }] });
		const change = placeBookmarks(lib, ['z'], UNSORTED_ID, 1, T3);
		expect(ids(change.bookmarks).sort()).toEqual(['x', 'y', 'z']);
		// x and y now share an order (x first by id), so z has no room between them.
		expect(ids(bookmarksIn(applyChange(lib, change), UNSORTED_ID))).toEqual(['x', 'z', 'y']);
	});

	it('moves a bookmark into another folder at a position', () => {
		let lib = base();
		lib = applyChange(lib, placeBookmarks(lib, ['b'], 'clients', 1, T3));
		expect(lib.bookmarks.get('b')?.folderId).toBe('clients');
		expect(bookmarksIn(lib, 'work')).toEqual([]);
	});

	it('places several bookmarks together, keeping their order', () => {
		let lib = build(
			(l) => ensureUnsorted(l),
			(l) => addBookmark(l, { url: 'https://1.test/', folderId: UNSORTED_ID }, T1, 'w'),
			(l) => addBookmark(l, { url: 'https://2.test/', folderId: UNSORTED_ID }, T1, 'x'),
			(l) => addBookmark(l, { url: 'https://3.test/', folderId: UNSORTED_ID }, T2, 'y'),
			(l) => addBookmark(l, { url: 'https://4.test/', folderId: UNSORTED_ID }, T3, 'z'),
			(l) => setSort(l, UNSORTED_ID, 'manual', T3)
		);
		const before = ids(bookmarksIn(lib, UNSORTED_ID));
		const [first, , third, fourth] = before;
		lib = applyChange(lib, placeBookmarks(lib, [fourth!, first!], UNSORTED_ID, 1, T3));
		const rest = before.filter((id) => id !== first && id !== fourth);
		expect(ids(bookmarksIn(lib, UNSORTED_ID))).toEqual([rest[0], fourth, first, rest[1]]);
		expect(third).toBe(rest[1]);
	});

	it('places several folders together, the ones inside going along', () => {
		let lib = base();
		lib = applyChange(lib, placeFolders(lib, ['home', 'work', 'clients'], null, 0, T3));
		expect(ids(treeFolders(lib, null))).toEqual(['work', 'home']);
		expect(ids(childFolders(lib, 'work'))).toEqual(['clients']);
	});

	it('moves a folder among its new siblings, and never inside itself', () => {
		let lib = base();
		lib = applyChange(lib, placeFolders(lib, ['home'], null, 0, T3));
		expect(ids(treeFolders(lib, null))).toEqual(['home', 'work']);
		lib = applyChange(lib, placeFolders(lib, ['home'], 'work', 0, T3));
		expect(ids(childFolders(lib, 'work'))).toEqual(['home', 'clients']);
		expect(() => placeFolders(lib, ['work'], 'clients', 0, T3)).toThrow(/inside itself/);
	});
});

describe('trash', () => {
	it('hides a trashed folder and everything in it from the tree, lists, search and saved-page checks', () => {
		let lib = base();
		lib = applyChange(lib, trashFolder(lib, 'work', T3));
		expect(ids(childFolders(lib, null))).toEqual(['unsorted', 'home']);
		expect(folderInTrash(lib, 'clients')).toBe(true);
		expect(liveFolder(lib, 'clients')).toBeUndefined();
		expect(bookmarkInTrash(lib, lib.bookmarks.get('a')!)).toBe(true);
		expect(findByUrl(lib, 'https://a.test/')).toBeUndefined();
		expect(ids(trashContents(lib).folders)).toEqual(['work']);
		expect(trashContents(lib).bookmarks).toEqual([]);
	});

	it('restores a folder with its contents, back where it was', () => {
		let lib = base();
		lib = applyChange(lib, trashFolder(lib, 'clients', T2));
		lib = applyChange(lib, restoreFolder(lib, 'clients', T3));
		expect(ids(childFolders(lib, 'work'))).toEqual(['clients']);
		expect(ids(bookmarksIn(lib, 'clients'))).toEqual(['a']);
	});

	it('restores a bookmark into Unsorted when its folder is in Trash', () => {
		let lib = base();
		lib = applyChange(lib, trashBookmark(lib, 'a', T2));
		expect(ids(trashContents(lib).bookmarks)).toEqual(['a']);
		lib = applyChange(lib, trashFolder(lib, 'clients', T2));
		expect(trashContents(lib).bookmarks).toEqual([]);
		lib = applyChange(lib, restoreBookmark(lib, 'a', T3));
		expect(lib.bookmarks.get('a')).toMatchObject({ trashed: null, folderId: UNSORTED_ID });
	});

	it("won't trash Unsorted", () => {
		expect(() => trashFolder(base(), UNSORTED_ID, T3)).toThrow(/Unsorted/);
	});

	it('empties Trash with what is inside trashed folders, even things trashed on their own', () => {
		let lib = base();
		lib = applyChange(lib, trashBookmark(lib, 'a', T1));
		lib = applyChange(lib, trashFolder(lib, 'work', T2));
		const change = emptyTrash(lib, T3);
		expect(ids(change.folders).sort()).toEqual(['clients', 'work']);
		expect(ids(change.bookmarks).sort()).toEqual(['a', 'b']);
		expect(change.bookmarks.every((b) => b.deleted === T3)).toBe(true);
	});

	it('deletes for good only what has been in Trash for 30 days', () => {
		let lib = base();
		lib = applyChange(lib, trashBookmark(lib, 'a', '2026-11-01T00:00:00.000Z'));
		lib = applyChange(lib, trashBookmark(lib, 'b', '2026-12-10T00:00:00.000Z'));
		expect(ids(expireTrash(lib, '2026-12-01T00:00:00.000Z').bookmarks)).toEqual(['a']);
		expect(expireTrash(lib, '2026-11-30T00:00:00.000Z').bookmarks).toEqual([]);
	});

	it('deletes a folder for good with what was trashed inside it', () => {
		let lib = base();
		lib = applyChange(lib, trashFolder(lib, 'clients', T2));
		expect(ids(deleteFolder(lib, 'work', T3).folders).sort()).toEqual(['clients', 'work']);
	});
});

describe('images', () => {
	it('saves a page with its image', () => {
		const { change } = savePage(base(), { url: 'https://new.test/', title: 'New', image: 'https://new.test/i.png' }, 'home', T2, 'n');
		expect(change.bookmarks[0]!.image).toBe('https://new.test/i.png');
	});

	it('fills in images and page titles only where there were none', () => {
		let lib = base();
		const page = (image: string, title: string, icon = '') => ({ image, icon, title });
		lib = applyChange(lib, fillFromPages(lib, new Map([['a', page('https://a.test/i.png', 'Page A')], ['b', page('', 'Page B')]]), T2));
		expect(lib.bookmarks.get('a')).toMatchObject({ image: 'https://a.test/i.png', pageTitle: 'A', updated: T2 });
		expect(lib.bookmarks.get('b')).toMatchObject({ image: '', pageTitle: 'Page B' });
		const again = fillFromPages(lib, new Map([['a', page('https://a.test/other.png', 'Other')], ['b', page('', 'Other')], ['gone', page('https://x.test/i.png', 'X')]]), T3);
		expect(again).toEqual({ folders: [], bookmarks: [] });
	});

	it('saves a page with its icon, and fills in an icon only where there was none', () => {
		const { change } = savePage(base(), { url: 'https://new.test/', title: 'New', icon: 'https://new.test/icon.png' }, 'home', T2, 'n');
		expect(change.bookmarks[0]!.icon).toBe('https://new.test/icon.png');
		let lib = base();
		lib = applyChange(lib, fillFromPages(lib, new Map([['a', { image: '', icon: 'https://a.test/icon.png', title: '' }]]), T2));
		expect(lib.bookmarks.get('a')).toMatchObject({ icon: 'https://a.test/icon.png', updated: T2 });
		expect(fillFromPages(lib, new Map([['a', { image: '', icon: 'https://a.test/other.png', title: '' }]]), T3)).toEqual({ folders: [], bookmarks: [] });
	});
});

describe('deleting from Trash', () => {
	it('deletes chosen entries for good, with what is inside a folder', () => {
		let lib = base();
		lib = applyChange(lib, trashFolder(lib, 'work', T2));
		lib = applyChange(lib, addBookmark(lib, { url: 'https://c.test/', folderId: 'home' }, T2, 'c'));
		lib = applyChange(lib, trashBookmark(lib, 'c', T2));
		const gone = deleteFromTrash(lib, ['work'], T3);
		expect(ids(gone.folders).sort()).toEqual(['clients', 'work']);
		expect(ids(gone.bookmarks).sort()).toEqual(['a', 'b']);
		expect(gone.folders.every((f) => f.deleted === T3)).toBe(true);
		lib = applyChange(lib, gone);
		expect(ids(trashContents(lib).bookmarks)).toEqual(['c']);
	});

	it('skips what is not in Trash, or only inside a trashed folder', () => {
		let lib = base();
		lib = applyChange(lib, trashFolder(lib, 'work', T2));
		expect(deleteFromTrash(lib, ['home', 'clients', 'a'], T3)).toEqual({ folders: [], bookmarks: [] });
	});
});

describe('deleting for good erases', () => {
	it('keeps nothing of a deleted folder or bookmark but its id and times', () => {
		let lib = base();
		lib = applyChange(lib, editBookmark(lib, 'a', { title: 'Mine', notes: 'private' }, T2));
		const gone = deleteFolder(lib, 'work', T3);
		const a = gone.bookmarks.find((b) => b.id === 'a')!;
		expect(a).toMatchObject({ id: 'a', url: '', pageTitle: '', title: '', notes: '', tags: {}, image: '', icon: '', created: T3, updated: T3, deleted: T3, trashed: null });
		expect(gone.folders.find((f) => f.id === 'work')).toMatchObject({ id: 'work', name: '', parentId: null, updated: T3, deleted: T3 });
	});

	it('erases a deleted tag\'s name', () => {
		let lib = base();
		lib = applyChange(lib, tagBookmarks(lib, ['a'], 'secret', T2));
		const t = findTag(lib, 'secret')!;
		expect(deleteTag(lib, t.id, T3).tags![0]).toMatchObject({ id: t.id, name: '', deleted: T3 });
	});
});

describe('batches', () => {
	const more = () => {
		const lib = base();
		return applyChange(lib, addBookmark(lib, { url: 'https://c.test/', folderId: 'home' }, T2, 'c'));
	};

	it('acts only on the topmost chosen folders, leaving out Unsorted', () => {
		expect(topmostFolders(base(), ['clients', 'work', UNSORTED_ID, 'home'])).toEqual(['work', 'home']);
	});

	it('trashes several folders and bookmarks as one change, and restores them all', () => {
		let lib = more();
		const trashed = trashFolders(lib, ['clients', 'home'], T3);
		expect(ids(trashed.folders).sort()).toEqual(['clients', 'home']);
		lib = applyChange(lib, trashed);
		expect(ids(childFolders(lib, null))).toEqual(['unsorted', 'work']);
		lib = applyChange(lib, restoreFolders(lib, ['clients', 'home'], T3));
		expect(ids(childFolders(lib, null))).toEqual(['unsorted', 'work', 'home']);

		const gone = trashBookmarks(lib, ['a', 'c', 'missing'], T3);
		expect(ids(gone.bookmarks).sort()).toEqual(['a', 'c']);
		lib = applyChange(lib, gone);
		expect(trashBookmarks(lib, ['a'], T3)).toEqual({ folders: [], bookmarks: [] });
		lib = applyChange(lib, restoreBookmarks(lib, ['a', 'c'], T3));
		expect(ids(bookmarksIn(lib, 'clients'))).toEqual(['a']);
		expect(ids(bookmarksIn(lib, 'home'))).toEqual(['c']);
	});

	it('moves several bookmarks, skipping those already there', () => {
		const lib = more();
		const moved = moveBookmarks(lib, ['a', 'b', 'c'], 'home', T3);
		expect(ids(moved.bookmarks).sort()).toEqual(['a', 'b']);
		expect(ids(bookmarksIn(applyChange(lib, moved), 'home')).sort()).toEqual(['a', 'b', 'c']);
		expect(() => moveBookmarks(lib, ['a'], 'nowhere', T3)).toThrow(/no longer exists/);
	});

	it('moves several folders to the end of a new parent, and refuses a move inside one of them', () => {
		const lib = more();
		const moved = applyChange(lib, moveFolders(lib, ['clients', 'home'], null, T3));
		expect(ids(childFolders(moved, null))).toEqual(['unsorted', 'work', 'home', 'clients']);
		expect(() => moveFolders(lib, ['work', 'home'], 'clients', T3)).toThrow(/inside itself/);
	});

	it('undoes a move of bookmarks, each back to its own folder and order, keeping later edits', () => {
		const lib = more();
		const places = (l: Library) => ['a', 'b', 'c'].map((id) => [l.bookmarks.get(id)!.folderId, l.bookmarks.get(id)!.order]);
		let after = applyChange(lib, moveBookmarks(lib, ['a', 'b', 'c'], 'home', T3));
		after = applyChange(after, editBookmark(after, 'a', { title: 'Renamed since' }, T3));
		const undone = applyChange(after, moveBack(after, lib, ['a', 'b', 'c'], 'home', T3));
		expect(places(undone)).toEqual(places(lib));
		expect(undone.bookmarks.get('a')!.title).toBe('Renamed since');
	});

	it('undoes a move of folders, back to their place among their siblings', () => {
		const lib = more();
		const after = applyChange(lib, moveFolders(lib, ['clients', 'home'], null, T3));
		const undone = applyChange(after, moveBack(after, lib, ['clients', 'home'], null, T3));
		expect(ids(childFolders(undone, null))).toEqual(ids(childFolders(lib, null)));
		expect(ids(childFolders(undone, 'work'))).toEqual(ids(childFolders(lib, 'work')));
	});

	it('leaves what moved on since a move, and refuses to undo into a folder that went', () => {
		const lib = more();
		const from = lib.bookmarks.get('a')!.folderId;
		const after = applyChange(lib, moveBookmarks(lib, ['a'], 'home', T3));
		const onward = applyChange(after, moveBookmarks(after, ['a'], 'unsorted', T3));
		expect(moveBack(onward, lib, ['a'], 'home', T3).bookmarks).toEqual([]);
		const trashed = applyChange(after, trashFolder(after, from, T3));
		expect(liveFolder(trashed, 'home')).toBeDefined();
		expect(() => moveBack(trashed, lib, ['a'], 'home', T3)).toThrow(/no longer exists/);
	});
});

describe('tags', () => {
	const T3 = '2026-12-17T14:00:00.000Z';
	const withEdits = (start: Library, ...edits: ((lib: Library) => Change)[]) => edits.reduce((lib, edit) => applyChange(lib, edit(lib)), start);
	const names = (lib: Library, id: string) => tagsOf(lib, lib.bookmarks.get(id)!).map((t) => t.name);

	it('makes a tag the first time its name is used, and reuses it after, whatever the case', () => {
		const lib = withEdits(base(), (l) => tagBookmarks(l, ['a'], ' Recipes ', T2), (l) => tagBookmarks(l, ['b'], 'recipes', T2));
		expect(liveTags(lib).map((t) => t.name)).toEqual(['Recipes']);
		expect(names(lib, 'a')).toEqual(['Recipes']);
		expect(names(lib, 'b')).toEqual(['Recipes']);
		expect(lib.bookmarks.get('a')!.updated).toBe(T2);
	});

	it('tags several at once, leaving ones that already have it unchanged', () => {
		const once = withEdits(base(), (l) => tagBookmarks(l, ['a'], 'Recipes', T2));
		const change = tagBookmarks(once, ['a', 'b'], 'Recipes', T3);
		expect(change.bookmarks.map((b) => b.id)).toEqual(['b']);
		expect(change.tags).toEqual([]);
	});

	it('refuses names a tag can\'t have, and bookmarks that are gone', () => {
		expect(() => tagBookmarks(base(), ['a'], '  ', T2)).toThrow(/needs a name/);
		expect(() => tagBookmarks(base(), ['a'], 'a,b', T2)).toThrow(/comma/);
		expect(() => tagBookmarks(base(), ['nope'], 'Recipes', T2)).toThrow(/no longer exists/);
	});

	it('takes a tag off, keeping the removal as a mark', () => {
		const tagged = withEdits(base(), (l) => tagBookmarks(l, ['a'], 'Recipes', T2));
		const id = findTag(tagged, 'recipes')!.id;
		const off = applyChange(tagged, untagBookmarks(tagged, ['a'], id, T3));
		expect(names(off, 'a')).toEqual([]);
		expect(off.bookmarks.get('a')!.tags[id]).toEqual({ on: false, at: T3 });
		expect(untagBookmarks(off, ['a'], id, T3).bookmarks).toEqual([]);
	});

	it('lists a bookmark\'s tags in the order they were put on, and counts each tag\'s bookmarks outside Trash', () => {
		const lib = withEdits(base(), (l) => tagBookmarks(l, ['a'], 'Zebra', T1), (l) => tagBookmarks(l, ['a', 'b'], 'Apple', T2), (l) => tagBookmarks(l, ['b'], 'Mango', T2));
		expect(names(lib, 'a')).toEqual(['Zebra', 'Apple']);
		expect(names(lib, 'b')).toEqual(['Apple', 'Mango']);
		const counts = tagCounts(applyChange(lib, trashBookmark(lib, 'b', T3)));
		expect(counts.get(findTag(lib, 'Apple')!.id)).toBe(1);
		expect(counts.get(findTag(lib, 'Mango')!.id)).toBeUndefined();
	});

	it('lists tags by last use, then most bookmarks, then name, unused last', () => {
		const tagged = withEdits(base(), (l) => tagBookmarks(l, ['a', 'b'], 'Most', T1), (l) => tagBookmarks(l, ['a'], 'Beta', T1), (l) => tagBookmarks(l, ['a'], 'Alpha', T1), (l) => tagBookmarks(l, ['b'], 'Newest', T2), (l) => tagBookmarks(l, ['b'], 'Gone', T3));
		const lib = withEdits(tagged, (l) => untagBookmarks(l, ['b'], findTag(l, 'Gone')!.id, T3));
		expect(recentTags(lib).map((t) => t.name)).toEqual(['Newest', 'Most', 'Alpha', 'Beta', 'Gone']);
	});

	it('groups the tag chooser\'s tags: the bookmark\'s own first, then the rest by last use', () => {
		const lib = withEdits(base(), (l) => tagBookmarks(l, ['a'], 'Beta', T1), (l) => tagBookmarks(l, ['a'], 'Alpha', T2), (l) => tagBookmarks(l, ['b'], 'Mine', T2));
		const shown = tagChooserGroups(lib, lib.bookmarks.get('b')!).map((g) => [g.heading, g.tags.map((t) => t.name)]);
		expect(shown).toEqual([
			['On this bookmark', ['Mine']],
			['Recent tags', ['Alpha', 'Beta']]
		]);
		expect(tagChooserGroups(base(), base().bookmarks.get('b')!)).toEqual([]);
	});

	it('lists five recent tags and then the rest by name once there are more than eight, none twice', () => {
		const tagged = (count: number) =>
			withEdits(base(), ...Array.from({ length: count }, (_, i) => (l: Library) => tagBookmarks(l, ['a'], `Tag ${i + 1}`, `2026-12-18T12:00:0${i}.000Z`)));
		const shown = (lib: Library) => tagChooserGroups(lib, lib.bookmarks.get('b')!).map((g) => [g.heading, g.tags.map((t) => t.name)]);
		expect(shown(tagged(8)).map(([heading]) => heading)).toEqual(['Recent tags']);
		expect(shown(tagged(9))).toEqual([
			['Recent tags', ['Tag 9', 'Tag 8', 'Tag 7', 'Tag 6', 'Tag 5']],
			['All tags', ['Tag 1', 'Tag 2', 'Tag 3', 'Tag 4']]
		]);
	});

	it('groups the tags one can merge into by last use, without itself', () => {
		const tagged = (count: number) =>
			withEdits(base(), ...Array.from({ length: count }, (_, i) => (l: Library) => tagBookmarks(l, ['a'], `Tag ${i + 1}`, `2026-12-18T12:00:0${i}.000Z`)));
		const shown = (lib: Library, name: string) => mergeTagGroups(lib, findTag(lib, name)!.id).map((g) => [g.heading, g.tags.map((t) => t.name)]);
		expect(shown(tagged(3), 'Tag 2')).toEqual([['Recent tags', ['Tag 3', 'Tag 1']]]);
		expect(shown(tagged(10), 'Tag 10')).toEqual([
			['Recent tags', ['Tag 9', 'Tag 8', 'Tag 7', 'Tag 6', 'Tag 5']],
			['All tags', ['Tag 1', 'Tag 2', 'Tag 3', 'Tag 4']]
		]);
		expect(shown(tagged(1), 'Tag 1')).toEqual([]);
	});

	it('finds tags whose name contains the text, ignoring case', () => {
		const lib = withEdits(base(), (l) => tagBookmarks(l, ['a'], 'Tag 3', T1), (l) => tagBookmarks(l, ['a'], 'Other', T1), (l) => tagBookmarks(l, ['a'], 'tag 30', T1));
		expect(tagsMatching(lib, 'G 3').map((t) => t.name)).toEqual(['Tag 3', 'tag 30']);
		expect(tagsMatching(lib, 'nothing')).toEqual([]);
	});

	it('lists a tag\'s bookmarks across folders, leaving out Trash', () => {
		const lib = withEdits(base(), (l) => tagBookmarks(l, ['a', 'b'], 'Recipes', T2));
		const id = findTag(lib, 'Recipes')!.id;
		expect(bookmarksTagged(lib, id, 'name-asc').map((b) => b.id)).toEqual(['a', 'b']);
		const trashed = applyChange(lib, trashBookmark(lib, 'a', T3));
		expect(bookmarksTagged(trashed, id, 'name-asc').map((b) => b.id)).toEqual(['b']);
		expect(bookmarksTagged(lib, 'nope', 'name-asc')).toEqual([]);
	});

	it('renames a tag as one record, and refuses a name another tag has', () => {
		const lib = withEdits(base(), (l) => tagBookmarks(l, ['a', 'b'], 'Recipes', T2), (l) => tagBookmarks(l, ['a'], 'Travel', T2));
		const id = findTag(lib, 'Recipes')!.id;
		const change = renameTag(lib, id, 'Cooking', T3);
		expect(change.bookmarks).toEqual([]);
		expect(change.tags).toHaveLength(1);
		const renamed = applyChange(lib, change);
		expect(names(renamed, 'b')).toEqual(['Cooking']);
		expect(() => renameTag(lib, id, 'travel', T3)).toThrow(/already a tag called “Travel”/);
		expect(renameTag(lib, id, 'Recipes', T3)).toEqual({ folders: [], bookmarks: [] });
		// A change of case is a rename.
		expect(renameTag(lib, id, 'recipes', T3).tags?.[0]?.name).toBe('recipes');
	});

	it('deletes a tag from every bookmark by changing the tag alone; the name used again is a new tag', () => {
		const lib = withEdits(base(), (l) => tagBookmarks(l, ['a', 'b'], 'Recipes', T2));
		const id = findTag(lib, 'Recipes')!.id;
		const change = deleteTag(lib, id, T3);
		expect(change.bookmarks).toEqual([]);
		const gone = applyChange(lib, change);
		expect(liveTags(gone)).toEqual([]);
		expect(names(gone, 'a')).toEqual([]);
		const remade = applyChange(gone, tagBookmarks(gone, ['b'], 'Recipes', T3));
		const newId = findTag(remade, 'Recipes')!.id;
		expect(newId).not.toBe(id);
		expect(names(remade, 'a')).toEqual([]);
		expect(names(remade, 'b')).toEqual(['Recipes']);
	});

	it('creates a tag on no bookmarks, refusing an empty, invalid or taken name', () => {
		const lib = withEdits(base(), (l) => tagBookmarks(l, ['a'], 'Recipes', T2));
		const change = createTag(lib, '  Travel  plans ', T3);
		expect(change.bookmarks).toEqual([]);
		const made = applyChange(lib, change);
		expect(findTag(made, 'travel plans')).toMatchObject({ name: 'Travel plans', updated: T3 });
		expect(tagCounts(made).get(findTag(made, 'Travel plans')!.id)).toBeUndefined();
		expect(() => createTag(lib, '   ', T3)).toThrow(/needs a name/);
		expect(() => createTag(lib, 'a,b', T3)).toThrow(/comma/);
		expect(() => createTag(lib, 'recipes', T3)).toThrow(/already a tag called “Recipes”/);
	});

	it('lists unused tags (on no bookmark outside Trash) and deletes several at once', () => {
		const lib = withEdits(
			base(),
			(l) => tagBookmarks(l, ['a'], 'Used', T2),
			(l) => tagBookmarks(l, ['b'], 'Only in Trash', T2),
			(l) => createTag(l, 'Empty', T2),
			(l) => trashBookmark(l, 'b', T2)
		);
		expect(unusedTags(lib).map((t) => t.name)).toEqual(['Empty', 'Only in Trash']);
		const change = deleteTags(lib, unusedTags(lib).map((t) => t.id), T3);
		expect(change.bookmarks).toEqual([]);
		expect(liveTags(applyChange(lib, change)).map((t) => t.name)).toEqual(['Used']);
		expect(deleteTags(lib, ['nope'], T3).tags ?? []).toEqual([]);
	});

	describe('merging', () => {
		/** a: Old; b: Old and New; c (in Trash): Old; d: neither. */
		const setup = () =>
			withEdits(
				base(),
				(l) => addBookmark(l, { url: 'https://c.test/', folderId: 'home' }, T1, 'c'),
				(l) => addBookmark(l, { url: 'https://d.test/', folderId: 'home' }, T1, 'd'),
				(l) => tagBookmarks(l, ['a', 'b', 'c'], 'Old', T2),
				(l) => tagBookmarks(l, ['b', 'd'], 'New', T2),
				(l) => untagBookmarks(l, ['d'], findTag(l, 'New')!.id, T2),
				(l) => trashBookmark(l, 'c', T2)
			);

		it('puts the chosen tag on every bookmark that had the other, once, Trash included, then deletes the other', () => {
			const lib = setup();
			const from = findTag(lib, 'Old')!.id;
			const into = findTag(lib, 'New')!.id;
			const change = mergeTags(lib, from, into, T3);
			expect(change.bookmarks.map((b) => b.id).sort()).toEqual(['a', 'b', 'c']);
			expect(change.tags).toHaveLength(1);
			const merged = applyChange(lib, change);
			for (const id of ['a', 'b', 'c']) expect(names(merged, id)).toEqual(['New']);
			expect(names(merged, 'd')).toEqual([]);
			expect(merged.bookmarks.get('a')!.tags[from]).toEqual({ on: false, at: T3 });
			expect(liveTags(merged).map((t) => t.name)).toEqual(['New']);
			expect(tagCounts(merged).get(into)).toBe(2);
		});

		it('refuses merging a tag into itself, and a tag that no longer exists', () => {
			const lib = setup();
			const from = findTag(lib, 'Old')!.id;
			const into = findTag(lib, 'New')!.id;
			expect(() => mergeTags(lib, from, from, T3)).toThrow(/into itself/);
			const gone = applyChange(lib, deleteTag(lib, into, T3));
			expect(() => mergeTags(gone, from, into, T3)).toThrow(/no longer exists/);
			expect(() => mergeTags(lib, 'nope', into, T3)).toThrow(/no longer exists/);
		});
	});
});

describe('the folders inside an open one', () => {
	const lib = build(
		(l) => ensureUnsorted(l),
		(l) => addFolder(l, { name: 'Work', parentId: null }, T1, 'work'),
		(l) => addFolder(l, { name: 'Clients', parentId: 'work' }, T1, 'clients'),
		(l) => addFolder(l, { name: 'Holds folders', parentId: 'work' }, T1, 'outer'),
		(l) => addFolder(l, { name: 'Deep', parentId: 'outer' }, T1, 'deep'),
		(l) => addFolder(l, { name: 'Tools', parentId: 'work' }, T1, 'tools'),
		(l) => setSort(l, 'clients', 'name-asc', T1),
		(l) => addBookmark(l, { url: 'https://c.test/', pageTitle: 'C', folderId: 'clients' }, T1, 'c'),
		(l) => addBookmark(l, { url: 'https://a.test/', pageTitle: 'A', folderId: 'clients' }, T1, 'a'),
		(l) => addBookmark(l, { url: 'https://b.test/', pageTitle: 'B', folderId: 'clients' }, T1, 'b'),
		(l) => addBookmark(l, { url: 'https://d.test/', folderId: 'deep' }, T1, 'd'),
		(l) => addBookmark(l, { url: 'https://t.test/', folderId: 'tools' }, T1, 't')
	);
	const shape = (l: Library) => folderGroups(l, 'work', 2).map((g) => [g.folder.id, ids(g.bookmarks), g.count]);

	it('lists those with bookmarks directly in them, in tree order, each with its first bookmarks in its own sort', () => {
		expect(shape(lib)).toEqual([
			['clients', ['a', 'b'], 3],
			['tools', ['t'], 1]
		]);
	});

	it('leaves out folders and bookmarks in Trash', () => {
		const trashed = applyChange(applyChange(lib, trashFolder(lib, 'tools', T2)), trashBookmark(lib, 'a', T2));
		expect(shape(trashed)).toEqual([['clients', ['b', 'c'], 2]]);
	});
});
