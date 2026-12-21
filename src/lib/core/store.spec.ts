import { describe, expect, it } from 'vitest';
import { memoryCoordinators } from '#lib/core/coordinate.ts';
import { memoryFolder } from '#lib/core/folder-memory.ts';
import { addBookmark, addFolder, applyChange, editBookmark, emptyLibrary, ensureUnsorted, findTag, setTopFolderSort, tagBookmarks, tagsOf, topFolderSort } from '#lib/core/library.ts';
import { loadLibrary, readRecord, rewriteOutdated, saveChange, type RecordRef } from '#lib/core/store.ts';
import { readText } from '#lib/core/folder.ts';
import { FORMAT, UNSORTED_ID } from '#lib/core/types.ts';

const T1 = '2026-12-17T12:00:00.000Z';
const T2 = '2026-12-17T13:00:00.000Z';
const T3 = '2026-12-17T14:00:00.000Z';

describe('store', () => {
	it('saves one file per record and loads them back', async () => {
		const folder = memoryFolder();
		const coord = memoryCoordinators().page();
		const lib = applyChange(emptyLibrary(), ensureUnsorted(emptyLibrary()));
		await saveChange(folder, coord, ensureUnsorted(emptyLibrary()));
		await saveChange(folder, coord, addFolder(lib, { name: 'Work', parentId: null }, T1, 'work'));
		await saveChange(folder, coord, addBookmark(lib, { url: 'https://a.test/', folderId: UNSORTED_ID }, T1, 'a'));
		expect([...folder.files.keys()].sort()).toEqual(['bookmarks/a.json', 'folders/unsorted.json', 'folders/work.json']);
		const { library, unreadable } = await loadLibrary(folder);
		expect(unreadable).toEqual([]);
		expect([...library.folders.keys()].sort()).toEqual(['unsorted', 'work']);
		expect(library.bookmarks.get('a')?.url).toBe('https://a.test/');
	});

	it('saves the settings record and loads it back', async () => {
		const folder = memoryFolder();
		const coord = memoryCoordinators().page();
		await saveChange(folder, coord, setTopFolderSort(emptyLibrary(), 'name-desc', T1));
		expect([...folder.files.keys()]).toEqual(['settings/settings.json']);
		expect(topFolderSort((await loadLibrary(folder)).library)).toBe('name-desc');
	});

	it('lists files that fail their check, and ignores files that are not records', async () => {
		const folder = memoryFolder({ 'folders/bad.json': '{"format":1}', 'folders/broken.json': '{', 'folders/notes.txt': 'x', 'other/x.json': '{}' });
		const { library, unreadable } = await loadLibrary(folder);
		expect(library.folders.size).toBe(0);
		expect(unreadable.map((u) => u.path)).toEqual(['folders/bad.json', 'folders/broken.json']);
		expect(await readRecord(folder, { kind: 'folder', id: 'bad' })).toBeNull();
	});

	it('tells the other pages what changed, not the page that saved', async () => {
		const folder = memoryFolder();
		const hub = memoryCoordinators();
		const sidePanel = hub.page();
		const manager = hub.page();
		const heardByManager: RecordRef[][] = [];
		const heardBySidePanel: RecordRef[][] = [];
		manager.listen((refs) => heardByManager.push(refs));
		sidePanel.listen((refs) => heardBySidePanel.push(refs));
		await saveChange(folder, sidePanel, ensureUnsorted(emptyLibrary()));
		expect(heardByManager).toEqual([[{ kind: 'folder', id: UNSORTED_ID }]]);
		expect(heardBySidePanel).toEqual([]);
	});

	it('keeps the newer copy when another page saved the record meanwhile', async () => {
		const folder = memoryFolder();
		const hub = memoryCoordinators();
		const [a, b] = [hub.page(), hub.page()];
		let lib = applyChange(emptyLibrary(), ensureUnsorted(emptyLibrary()));
		lib = applyChange(lib, await saveChange(folder, a, addBookmark(lib, { url: 'https://a.test/', folderId: UNSORTED_ID }, T1, 'x')));
		await saveChange(folder, b, editBookmark(lib, 'x', { title: 'From B' }, T3));
		const stale = await saveChange(folder, a, editBookmark(lib, 'x', { title: 'From A' }, T2));
		expect(stale.bookmarks[0]?.title).toBe('From B');
		expect((await readRecord(folder, { kind: 'bookmark', id: 'x' }))).toMatchObject({ title: 'From B', updated: T3 });
	});

	it('keeps tags added by two pages to the same bookmark, and saves and loads tag records', async () => {
		const folder = memoryFolder();
		const hub = memoryCoordinators();
		const [a, b] = [hub.page(), hub.page()];
		let lib = applyChange(emptyLibrary(), ensureUnsorted(emptyLibrary()));
		lib = applyChange(lib, await saveChange(folder, a, addBookmark(lib, { url: 'https://a.test/', folderId: UNSORTED_ID }, T1, 'x')));
		await saveChange(folder, b, tagBookmarks(lib, ['x'], 'Recipes', T3));
		const stale = await saveChange(folder, a, tagBookmarks(lib, ['x'], 'Travel', T2));
		const loaded = (await loadLibrary(folder)).library;
		expect(tagsOf(loaded, loaded.bookmarks.get('x')!).map((t) => t.name)).toEqual(['Travel', 'Recipes']);
		expect(stale.bookmarks[0]?.updated).toBe(T3);
		expect(findTag(loaded, 'recipes')?.name).toBe('Recipes');
	});

	it('runs saves from different pages one at a time', async () => {
		const hub = memoryCoordinators();
		const [a, b] = [hub.page(), hub.page()];
		const order: string[] = [];
		const slow = a.exclusive(async () => {
			order.push('a start');
			await new Promise((r) => setTimeout(r, 10));
			order.push('a end');
		});
		const fast = b.exclusive(async () => order.push('b'));
		await Promise.all([slow, fast]);
		expect(order).toEqual(['a start', 'a end', 'b']);
	});
});

describe('records in an older format', () => {
	const D = '2026-12-18T12:00:00.000Z';
	const old = { format: 5, id: 'b1', url: 'https://a.test/', pageTitle: 'A', title: '', notes: 'private', folderId: 'unsorted', tags: {}, order: 1, image: '', icon: '', created: T1, updated: D, trashed: null, deleted: D };

	it('are listed when loaded and written again in the current format, erasing old tombstones on disk', async () => {
		const folder = memoryFolder();
		const coordinator = memoryCoordinators().page();
		await folder.write('bookmarks/b1.json', JSON.stringify(old));
		const { library, outdated } = await loadLibrary(folder);
		expect(outdated).toEqual([{ kind: 'bookmark', id: 'b1' }]);
		expect(library.bookmarks.get('b1')!.notes).toBe('');
		await rewriteOutdated(folder, coordinator, outdated);
		const text = (await readText(folder, 'bookmarks/b1.json'))!;
		expect(text).not.toContain('private');
		expect(JSON.parse(text).format).toBe(FORMAT);
		expect((await loadLibrary(folder)).outdated).toEqual([]);
	});

	it('leaves a record another page has saved since in the current format', async () => {
		const folder = memoryFolder();
		const coordinator = memoryCoordinators().page();
		await folder.write('bookmarks/b1.json', JSON.stringify({ ...old, deleted: null, notes: 'old' }));
		const { outdated } = await loadLibrary(folder);
		const lib = applyChange(emptyLibrary(), ensureUnsorted(emptyLibrary()));
		await saveChange(folder, coordinator, ensureUnsorted(lib));
		const current = { ...old, format: 7, deleted: null, notes: 'newer', updated: T3 };
		await folder.write('bookmarks/b1.json', JSON.stringify(current));
		await rewriteOutdated(folder, coordinator, outdated);
		expect(JSON.parse((await readText(folder, 'bookmarks/b1.json'))!).notes).toBe('newer');
	});
});
