import { describe, expect, it } from 'vitest';
import {
	addBookmark,
	addFolder,
	applyChange,
	bookmarksIn,
	childFolders,
	deleteBookmark,
	deleteFolder,
	editBookmark,
	editFolder,
	emptyLibrary,
	ensureUnsorted,
	folderContents,
	folderOptions,
	folderPath,
	normalizeUrl,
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
		(l) => ensureUnsorted(l, T1),
		(l) => addFolder(l, { name: 'Work', parentId: null }, T1, 'work'),
		(l) => addFolder(l, { name: 'Clients', parentId: 'work' }, T1, 'clients'),
		(l) => addFolder(l, { name: 'Home', parentId: null }, T1, 'home'),
		(l) => addBookmark(l, { url: 'https://a.test/', pageTitle: 'A', folderId: 'clients' }, T1, 'a'),
		(l) => addBookmark(l, { url: 'b.test', folderId: 'work' }, T2, 'b')
	);

describe('folders', () => {
	it('makes Unsorted once, and lists folders in order', () => {
		const lib = base();
		expect(ensureUnsorted(lib, T2).folders).toEqual([]);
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
		expect(() => normalizeUrl('ftp://x.test')).toThrow(/only http and https/);
	});

	it('lists a folder newest first', () => {
		const lib = applyChange(base(), addBookmark(base(), { url: 'https://c.test', folderId: 'work' }, T1, 'c'));
		expect(bookmarksIn(lib, 'work').map((b) => b.id)).toEqual(['b', 'c']);
	});

	it('edits your title, description and folder, keeping what is not given', () => {
		const b = editBookmark(base(), 'a', { title: ' Mine ', description: 'notes', folderId: 'home' }, T2).bookmarks[0];
		expect(b).toMatchObject({ title: 'Mine', description: 'notes', folderId: 'home', pageTitle: 'A', url: 'https://a.test/', created: T1, updated: T2 });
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
		expect(folderOptions(base(), 'work').map((o) => o.id)).toEqual([UNSORTED_ID, 'home']);
	});
});
