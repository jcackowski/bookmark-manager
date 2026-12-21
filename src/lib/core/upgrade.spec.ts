import { describe, expect, it } from 'vitest';
import { memoryFolder } from '#lib/core/folder-memory.ts';
import { loadLibrary } from '#lib/core/store.ts';
import { readExport } from '#lib/core/transfer.ts';
import { FORMAT, startOrder } from '#lib/core/types.ts';
import { BOOKMARK_STEPS, FOLDER_STEPS, SETTINGS_STEPS, TAG_STEPS, upgradeBookmark, upgradeFolder, upgradeSettings, upgradeTag } from '#lib/core/upgrade.ts';
import { checkBookmark, checkFolder, checkSettings, checkTag } from '#lib/core/validate.ts';

const T = '2026-12-17T12:00:00.000Z';
const folder1 = { format: 1, id: 'f1', name: 'Work', parentId: null, order: 3, updated: T, deleted: null };
const bookmark1 = { format: 1, id: 'b1', url: 'https://a.test/', pageTitle: 'A', title: '', description: '', folderId: 'f1', tags: [], created: T, updated: T, deleted: null };

describe('upgrade', () => {
	it('has a step from every format below the current one', () => {
		for (let f = 1; f < FORMAT; f++) {
			expect(FOLDER_STEPS[f]).toBeTypeOf('function');
			expect(BOOKMARK_STEPS[f]).toBeTypeOf('function');
		}
		for (let f = 3; f < FORMAT; f++) expect(SETTINGS_STEPS[f]).toBeTypeOf('function');
	});

	it('turns a format 1 folder into one that lists newest first and is not in Trash, keeping when it was changed', () => {
		expect(checkFolder(upgradeFolder(folder1))).toEqual({ ...folder1, format: FORMAT, sort: 'date-desc', icon: null, trashed: null });
	});

	it('gives a format 1 bookmark a manual position in newest-first order, no image, and not in Trash', () => {
		const { description, ...rest } = bookmark1;
		expect(checkBookmark(upgradeBookmark(bookmark1))).toEqual({ ...rest, notes: description, format: FORMAT, order: startOrder(T), image: '', icon: '', tags: {}, trashed: null });
	});

	it('moves a format 2 bookmark\'s description to its notes', () => {
		const bookmark2 = { ...bookmark1, format: 2, description: 'Low and slow', order: 1, image: '', trashed: null };
		const upgraded = checkBookmark(upgradeBookmark(bookmark2));
		expect(upgraded.notes).toBe('Low and slow');
		expect(upgraded).not.toHaveProperty('description');
	});

	it('gives a format 3 bookmark no icon, and moves a format 3 settings record on unchanged', () => {
		const bookmark3 = { ...bookmark1, format: 3, notes: '', order: 1, image: '', trashed: null };
		delete (bookmark3 as Partial<typeof bookmark3>).description;
		expect(checkBookmark(upgradeBookmark(bookmark3))).toMatchObject({ format: FORMAT, icon: '' });
		const settings3 = { format: 3, id: 'settings', topFolderSort: 'manual', updated: T };
		expect(checkSettings(upgradeSettings(settings3))).toEqual({ ...settings3, format: FORMAT });
	});

	it('turns a format 4 bookmark\'s tag list into marks, keeping when it was changed', () => {
		const bookmark4 = { format: 4, id: 'b1', url: 'https://a.test/', pageTitle: 'A', title: '', notes: '', folderId: 'f1', tags: [], order: 1, image: '', icon: '', created: T, updated: T, trashed: null, deleted: null };
		expect(checkBookmark(upgradeBookmark(bookmark4))).toEqual({ ...bookmark4, format: FORMAT, tags: {} });
		expect(checkBookmark(upgradeBookmark({ ...bookmark4, tags: ['t1'] })).tags).toEqual({ t1: { on: true, at: T } });
	});

	it('moves format 4 folders and settings on unchanged, and reads current tags as they are', () => {
		const folder4 = { format: 4, id: 'f1', name: 'Work', parentId: null, order: 0, sort: 'manual', updated: T, trashed: null, deleted: null };
		expect(checkFolder(upgradeFolder(folder4))).toEqual({ ...folder4, format: FORMAT, icon: null });
		const tag = { format: FORMAT, id: 't-1', name: 'Recipes', updated: T, deleted: null };
		expect(checkTag(upgradeTag(tag))).toEqual(tag);
	});

	it('leaves current records and things that are not records as they are', () => {
		const current = upgradeFolder(folder1);
		expect(upgradeFolder(current)).toEqual(current);
		expect(upgradeFolder('x')).toBe('x');
		expect(upgradeBookmark({ format: 99 })).toEqual({ format: 99 });
	});

	it('reads format 1 files from the bookmarks folder', async () => {
		const folder = memoryFolder({ 'folders/f1.json': JSON.stringify(folder1), 'bookmarks/b1.json': JSON.stringify(bookmark1) });
		const { library, unreadable } = await loadLibrary(folder);
		expect(unreadable).toEqual([]);
		expect(library.folders.get('f1')?.sort).toBe('date-desc');
		expect(library.bookmarks.get('b1')?.order).toBe(startOrder(T));
	});

	it('reads a format 1 bookmarks.json (a backup, or the cloud file before an update)', () => {
		const { change, invalid } = readExport(JSON.stringify({ app: 'bookmark-manager', format: 1, exported: T, folders: [folder1], bookmarks: [bookmark1] }));
		expect(invalid).toBe(0);
		expect(change.folders[0]?.format).toBe(FORMAT);
		expect(change.bookmarks[0]?.trashed).toBeNull();
	});
});

describe('format 6', () => {
	const D = '2026-12-18T12:00:00.000Z';
	const bookmark5 = { format: 5, id: 'b1', url: 'https://a.test/', pageTitle: 'A', title: 'Mine', notes: 'private', folderId: 'f1', tags: { 't-1': { on: true, at: T } }, order: 1, image: '', icon: '', created: T, updated: D, trashed: null, deleted: D };

	it('erases what a format 5 tombstone held, keeping when it was changed', () => {
		expect(checkBookmark(upgradeBookmark(bookmark5))).toEqual({ ...bookmark5, format: FORMAT, url: '', pageTitle: '', title: '', notes: '', folderId: 'unsorted', tags: {}, order: 0, created: D });
		expect(checkFolder(upgradeFolder({ format: 5, id: 'f1', name: 'Work', parentId: 'p', order: 3, sort: 'name-asc', updated: D, trashed: T, deleted: D }))).toEqual({ format: FORMAT, id: 'f1', name: '', parentId: null, order: 0, sort: 'manual', icon: null, updated: D, trashed: null, deleted: D });
		expect(checkTag(upgradeTag({ format: 5, id: 't-1', name: 'Secret', updated: D, deleted: D }))).toEqual({ format: FORMAT, id: 't-1', name: '', updated: D, deleted: D });
		expect(TAG_STEPS[5]).toBeTypeOf('function');
	});

	it('leaves a live format 5 record as it was', () => {
		const live = { ...bookmark5, deleted: null };
		expect(checkBookmark(upgradeBookmark(live))).toEqual({ ...live, format: FORMAT });
	});
});

describe('format 7', () => {
	it('gives a format 6 folder the plain icon and moves other records on, keeping when they were changed', () => {
		const folder6 = { format: 6, id: 'f1', name: 'Work', parentId: null, order: 0, sort: 'manual', updated: T, trashed: null, deleted: null };
		expect(checkFolder(upgradeFolder(folder6))).toEqual({ ...folder6, format: 7, icon: null });
		const tag6 = { format: 6, id: 't-1', name: 'Recipes', updated: T, deleted: null };
		expect(checkTag(upgradeTag(tag6))).toEqual({ ...tag6, format: 7 });
	});
});
