import { describe, expect, it } from 'vitest';
import { memoryCoordinators } from '#lib/core/coordinate.ts';
import { memoryFolder } from '#lib/core/folder-memory.ts';
import { addBookmark, addFolder, applyChange, bookmarksIn, childFolders, editBookmark, emptyLibrary, ensureUnsorted, setTopFolderSort, type Change, type Library } from '#lib/core/library.ts';
import { exportHtml, exportJson, importHtml, mergedCounts, readExport } from '#lib/core/transfer.ts';
import { saveChange } from '#lib/core/store.ts';
import { FORMAT, UNSORTED_ID } from '#lib/core/types.ts';

const T1 = '2026-12-17T12:00:00.000Z';
const T2 = '2026-12-17T13:00:00.000Z';
const T3 = '2026-12-17T14:00:00.000Z';

function build(...edits: ((lib: Library) => Change)[]): Library {
	return edits.reduce((lib, edit) => applyChange(lib, edit(lib)), emptyLibrary());
}

const lib = () =>
	build(
		(l) => ensureUnsorted(l),
		(l) => addFolder(l, { name: 'Grills', parentId: null }, T1, 'grills'),
		(l) => addFolder(l, { name: 'Recipes', parentId: 'grills' }, T1, 'recipes'),
		(l) => addBookmark(l, { url: 'https://brisket.test/', pageTitle: 'Brisket', title: 'My brisket', notes: 'Low and slow', folderId: 'recipes' }, T1, 'b1'),
		(l) => addBookmark(l, { url: 'https://inbox.test/', folderId: UNSORTED_ID }, T1, 'b2')
	);

let n = 0;
const newId = () => `id-${++n}`;

describe('exportJson', () => {
	it('holds every live record in tree order', () => {
		const file = exportJson(lib(), T2);
		expect(file).toMatchObject({ app: 'bookmark-manager', format: FORMAT, exported: T2 });
		expect(file.folders.map((f) => f.id)).toEqual([UNSORTED_ID, 'grills', 'recipes']);
		expect(file.bookmarks.map((b) => b.id)).toEqual(['b2', 'b1']);
	});
});

describe('exportHtml and importHtml', () => {
	it('round-trips through a browser file into a new folder, with your titles and notes', () => {
		const html = exportHtml(lib());
		const { change, rootId, counts } = importHtml(emptyLibrary(), html, 'Imported 2026-12-17', T2, newId);
		expect(counts).toEqual({ folders: 3, bookmarks: 2, alreadySaved: 0, skipped: 0 });
		const after = applyChange(emptyLibrary(), change);
		expect(childFolders(after, null).map((f) => f.name)).toEqual(['Imported 2026-12-17']);
		expect(childFolders(after, rootId).map((f) => f.name)).toEqual(['Unsorted', 'Grills']);
		const recipes = childFolders(after, childFolders(after, rootId)[1]!.id)[0]!;
		expect(recipes.name).toBe('Recipes');
		expect(bookmarksIn(after, recipes.id)[0]).toMatchObject({ url: 'https://brisket.test/', pageTitle: 'My brisket', notes: 'Low and slow', created: T1 });
	});

	it('leaves out pages already saved, repeats in the file, and addresses that are not web pages', () => {
		const html = `<DL><p><DT><A HREF="https://inbox.test">Inbox</A><DT><A HREF="https://new.test/">New</A><DT><A HREF="https://new.test">Again</A><DT><A HREF="javascript:alert(1)">Script</A></DL><p>`;
		const { change, counts } = importHtml(lib(), html, 'Imported', T2, newId);
		expect(counts).toEqual({ folders: 0, bookmarks: 1, alreadySaved: 2, skipped: 1 });
		expect(change.bookmarks.map((b) => b.url)).toEqual(['https://new.test/']);
		expect(change.folders[0]).toMatchObject({ name: 'Imported', parentId: null, order: 2 });
	});
});

describe('importHtml order', () => {
	it("keeps each folder's bookmarks in the file's order, under a manual sort", () => {
		const html = '<DL><p><DT><A HREF="https://z.test/" ADD_DATE="1">Zed</A><DT><A HREF="https://a.test/" ADD_DATE="3">Ay</A><DT><A HREF="https://m.test/" ADD_DATE="2">Em</A></DL><p>';
		const { change, rootId } = importHtml(emptyLibrary(), html, 'Imported', T2, newId);
		const imported = applyChange(emptyLibrary(), change);
		expect(imported.folders.get(rootId!)?.sort).toBe('manual');
		expect(bookmarksIn(imported, rootId!).map((b) => b.pageTitle)).toEqual(['Zed', 'Ay', 'Em']);
	});
});

describe('importHtml with nothing new', () => {
	it('makes no folders when every page is already saved, or the file has none', () => {
		const again = importHtml(lib(), exportHtml(lib()), 'Imported', T2, newId);
		expect(again).toMatchObject({ change: { folders: [], bookmarks: [] }, rootId: null });
		expect(again.counts.alreadySaved).toBe(2);
		expect(importHtml(lib(), '<p>not bookmarks</p>', 'Imported', T2, newId)).toMatchObject({ change: { folders: [], bookmarks: [] }, rootId: null, counts: { bookmarks: 0, alreadySaved: 0 } });
	});
});

describe('readExport', () => {
	it('reads back what exportJson wrote', () => {
		const { change, invalid } = readExport(JSON.stringify(exportJson(lib(), T2)));
		expect(invalid).toBe(0);
		expect(change.folders).toHaveLength(3);
		expect(change.bookmarks).toHaveLength(2);
	});

	it('carries the settings', () => {
		const l = applyChange(lib(), setTopFolderSort(lib(), 'name-asc', T2));
		expect(readExport(JSON.stringify(exportJson(l, T2))).change.settings).toEqual([{ format: FORMAT, id: 'settings', topFolderSort: 'name-asc', updated: T2 }]);
	});

	it('refuses files that are not this app’s, or from another version, and counts bad records', () => {
		expect(() => readExport('{')).toThrow(/valid JSON/);
		expect(() => readExport('{"app":"other"}')).toThrow(/exported from this app/);
		expect(() => readExport('{"app":"bookmark-manager","format":9}')).toThrow(/newer version/);
		const file = exportJson(lib(), T2);
		const bad = { ...file, bookmarks: [...file.bookmarks, { id: 'nope' }] };
		expect(readExport(JSON.stringify(bad)).invalid).toBe(1);
	});

	it('merges a backup without undoing newer edits', async () => {
		const backup = JSON.stringify(exportJson(lib(), T2));
		const folder = memoryFolder();
		const coord = memoryCoordinators().page();
		const all = lib();
		await saveChange(folder, coord, { folders: [...all.folders.values()], bookmarks: [...all.bookmarks.values()] });
		await saveChange(folder, coord, editBookmark(all, 'b1', { title: 'Edited later' }, T3));
		const sent = readExport(backup).change;
		const saved = await saveChange(folder, coord, sent);
		expect(saved.bookmarks.find((b) => b.id === 'b1')?.title).toBe('Edited later');
		expect(mergedCounts(sent, saved)).toEqual({ folders: 3, bookmarks: 1, keptNewer: 1 });
	});
});
