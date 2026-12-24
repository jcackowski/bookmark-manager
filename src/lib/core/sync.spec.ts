import { describe, expect, it } from 'vitest';
import { memoryCoordinators } from '#lib/core/coordinate.ts';
import { memoryFolder } from '#lib/core/folder-memory.ts';
import { addBookmark, addFolder, applyChange, findTag, liveTags, mergeTags, renameTag, tagBookmarks, tagsOf, untagBookmarks, deleteBookmark, editBookmark, emptyLibrary, ensureUnsorted, setSort, trashFolder, setTopFolderSort, topFolderSort, type Change, type Library } from '#lib/core/library.ts';
import { FileChanged } from '#lib/core/remote-error.ts';
import { loadLibrary, saveChange } from '#lib/core/store.ts';
import { isLargeRemoval, keepRemoved, LargeRemoval, merge, newer, snapshot, syncOnce, type RemoteStore, type SyncOptions } from '#lib/core/sync.ts';
import { FORMAT, UNSORTED_ID } from '#lib/core/types.ts';

let clock = 0;
const tick = () => new Date(Date.UTC(2026, 11, 17, 12, 0, clock++)).toISOString();

/** A cloud file in memory, with a hook that runs just before each write lands. */
function memoryRemote() {
	const state = { copies: [] as string[], writes: 0, beforeWrite: null as null | (() => Promise<void>) };
	const store: RemoteStore = {
		async read() {
			return [...state.copies];
		},
		async write(text) {
			const hook = state.beforeWrite;
			state.beforeWrite = null;
			if (hook) await hook();
			state.copies = [text];
			state.writes++;
		}
	};
	return { state, store };
}

/** A device: its own local storage, editing through the same functions the app uses. */
function device() {
	const folder = memoryFolder();
	const coordinator = memoryCoordinators().page();
	return {
		folder,
		coordinator,
		async lib(): Promise<Library> {
			return (await loadLibrary(folder)).library;
		},
		async edit(make: (lib: Library) => Change) {
			await saveChange(folder, coordinator, make(await this.lib()));
		},
		sync(remote: RemoteStore, options?: SyncOptions) {
			return syncOnce(folder, coordinator, remote, tick, options);
		}
	};
}

const live = (lib: Library) => [...lib.bookmarks.values()].filter((b) => !b.deleted).map((b) => b.url).sort();

describe('newer', () => {
	it('keeps the later edit, and picks the same copy on a tie whichever way round', () => {
		const a = { format: 7, id: 'x', name: 'A', parentId: null, order: 0, sort: 'date-desc', icon: null, updated: '2026-01-01T00:00:00.000Z', trashed: null, deleted: null } as const;
		const b = { ...a, name: 'B', updated: '2026-01-02T00:00:00.000Z' };
		expect(newer(a, b)).toBe(b);
		const tie = { ...a, name: 'Z' };
		expect(newer(a, tie)).toBe(newer(tie, a));
	});
});

describe('merge', () => {
	it('takes newer remote records, keeps newer local ones, and says when the file is behind', () => {
		const t1 = tick();
		const t2 = tick();
		let local = emptyLibrary();
		local = { ...local, folders: new Map([['f', { format: 7, id: 'f', name: 'Local newer', parentId: null, order: 0, sort: 'date-desc', icon: null, updated: t2, trashed: null, deleted: null }]]) };
		const remote: Change = { folders: [{ format: 7, id: 'f', name: 'Remote older', parentId: null, order: 0, sort: 'date-desc', icon: null, updated: t1, trashed: null, deleted: null }], bookmarks: [] };
		expect(merge(local, remote)).toMatchObject({ toLocal: { folders: [], bookmarks: [] }, remoteStale: true });
		const remoteNewer: Change = { folders: [{ format: 7, id: 'f', name: 'Remote newest', parentId: null, order: 0, sort: 'date-desc', icon: null, updated: tick(), trashed: null, deleted: null }], bookmarks: [] };
		const m = merge(local, remoteNewer);
		expect(m.toLocal.folders.map((f) => f.name)).toEqual(['Remote newest']);
		expect(m.remoteStale).toBe(false);
	});
});

describe('snapshot', () => {
	it('includes deleted records, sorted by id', () => {
		let lib = emptyLibrary();
		const now = tick();
		const apply = (c: Change) => {
			lib = applyChange(lib, c);
		};
		apply(ensureUnsorted(lib));
		apply(addBookmark(lib, { url: 'https://b.test/', folderId: UNSORTED_ID }, now, 'b'));
		apply(addBookmark(lib, { url: 'https://a.test/', folderId: UNSORTED_ID }, now, 'a'));
		apply(deleteBookmark(lib, 'b', tick()));
		const s = snapshot(lib, now);
		expect(s.bookmarks.map((b) => [b.id, !!b.deleted])).toEqual([['a', false], ['b', true]]);
	});
});

describe('syncOnce', () => {
	it('carries bookmarks, edits and deletions between two devices', async () => {
		const { state, store } = memoryRemote();
		const a = device();
		const b = device();
		await a.edit((l) => ensureUnsorted(l));
		await a.edit((l) => addBookmark(l, { url: 'https://one.test/', folderId: UNSORTED_ID }, tick(), 'one'));
		expect(await a.sync(store)).toMatchObject({ pulled: 0, pushed: 2 });
		expect(state.copies).toHaveLength(1);

		expect(await b.sync(store)).toMatchObject({ pulled: 2, pushed: 0 });
		expect(live(await b.lib())).toEqual(['https://one.test/']);

		await b.edit((l) => editBookmark(l, 'one', { title: 'Edited on B' }, tick()));
		await b.edit((l) => addBookmark(l, { url: 'https://two.test/', folderId: UNSORTED_ID }, tick(), 'two'));
		await b.sync(store);
		await a.sync(store);
		expect((await a.lib()).bookmarks.get('one')?.title).toBe('Edited on B');

		await a.edit((l) => deleteBookmark(l, 'two', tick()));
		await a.sync(store);
		await b.sync(store);
		expect(live(await b.lib())).toEqual(['https://one.test/']);
	});

	it('carries the settings between two devices, the later change winning', async () => {
		const { store } = memoryRemote();
		const a = device();
		const b = device();
		await a.edit((l) => setTopFolderSort(l, 'name-asc', tick()));
		await a.sync(store);
		await b.sync(store);
		expect(topFolderSort(await b.lib())).toBe('name-asc');

		await b.edit((l) => setTopFolderSort(l, 'name-desc', tick()));
		await a.edit((l) => setTopFolderSort(l, 'manual', tick()));
		await b.sync(store);
		await a.sync(store);
		await b.sync(store);
		expect(topFolderSort(await a.lib())).toBe('manual');
		expect(topFolderSort(await b.lib())).toBe('manual');
	});

	it('keeps a changed Unsorted when a fresh device makes its own Unsorted', async () => {
		const { store } = memoryRemote();
		const a = device();
		const b = device();
		await a.edit((l) => ensureUnsorted(l));
		await a.edit((l) => setSort(l, UNSORTED_ID, 'name-asc', tick()));
		await a.sync(store);
		await b.edit((l) => ensureUnsorted(l));
		await b.sync(store);
		await a.sync(store);
		expect((await a.lib()).folders.get(UNSORTED_ID)?.sort).toBe('name-asc');
		expect((await b.lib()).folders.get(UNSORTED_ID)?.sort).toBe('name-asc');
	});

	it('writes nothing when the file already matches', async () => {
		const { state, store } = memoryRemote();
		const a = device();
		await a.edit((l) => ensureUnsorted(l));
		await a.sync(store);
		const writes = state.writes;
		expect(await a.sync(store)).toEqual({ pulled: 0, pushed: 0, invalid: 0 });
		expect(state.writes).toBe(writes);
	});

	it('keeps both devices’ changes when the other one writes during a sync', async () => {
		const { state, store } = memoryRemote();
		const a = device();
		const b = device();
		await a.edit((l) => ensureUnsorted(l));
		await a.sync(store);
		await b.sync(store);
		await a.edit((l) => addBookmark(l, { url: 'https://from-a.test/', folderId: UNSORTED_ID }, tick(), 'from-a'));
		await b.edit((l) => addBookmark(l, { url: 'https://from-b.test/', folderId: UNSORTED_ID }, tick(), 'from-b'));
		// B's whole sync lands between A's read and A's write, so A's first write would drop B's bookmark.
		state.beforeWrite = async () => {
			await b.sync(store);
		};
		await a.sync(store);
		// A overwrote B's bookmark in the file; B still has it and sends it again on its next pass.
		expect(live(await b.lib())).toEqual(['https://from-b.test/']);
		await b.sync(store);
		expect(live(await b.lib())).toEqual(['https://from-a.test/', 'https://from-b.test/']);
		expect(state.copies[0]).toContain('https://from-b.test/');
		await a.sync(store);
		expect(live(await a.lib())).toEqual(['https://from-a.test/', 'https://from-b.test/']);
	});

	it('merges again when another device writes between this one’s write and its read-back', async () => {
		const { state, store } = memoryRemote();
		const a = device();
		const b = device();
		await a.edit((l) => ensureUnsorted(l));
		await a.sync(store);
		await b.sync(store);
		await a.edit((l) => addBookmark(l, { url: 'https://from-a.test/', folderId: UNSORTED_ID }, tick(), 'from-a'));
		await b.edit((l) => addBookmark(l, { url: 'https://from-b.test/', folderId: UNSORTED_ID }, tick(), 'from-b'));
		// A's write lands, then B overwrites it with an older view before A reads back.
		const realRead = store.read;
		let reads = 0;
		store.read = async () => {
			reads++;
			if (reads === 2) state.copies = [JSON.stringify(snapshot(await b.lib(), tick()))];
			return realRead();
		};
		await a.sync(store);
		store.read = realRead;
		expect(state.copies[0]).toContain('https://from-a.test/');
		expect(state.copies[0]).toContain('https://from-b.test/');
	});

	it('merges and tries again when the service refuses a write because the file changed', async () => {
		const { state, store } = memoryRemote();
		const a = device();
		const b = device();
		await a.edit((l) => ensureUnsorted(l));
		await a.sync(store);
		await b.sync(store);
		await a.edit((l) => addBookmark(l, { url: 'https://from-a.test/', folderId: UNSORTED_ID }, tick(), 'from-a'));
		await b.edit((l) => addBookmark(l, { url: 'https://from-b.test/', folderId: UNSORTED_ID }, tick(), 'from-b'));
		state.beforeWrite = async () => {
			await b.sync(store);
			throw new FileChanged();
		};
		await a.sync(store);
		await b.sync(store);
		expect(live(await a.lib())).toEqual(['https://from-a.test/', 'https://from-b.test/']);
		expect(live(await b.lib())).toEqual(live(await a.lib()));
	});

	it('gives up after three refused writes, and leaves the file as it was', async () => {
		const { state, store } = memoryRemote();
		const a = device();
		await a.edit((l) => ensureUnsorted(l));
		let tries = 0;
		const refusing: RemoteStore = {
			read: () => store.read(),
			write: async () => {
				tries++;
				throw new FileChanged();
			}
		};
		await expect(a.sync(refusing)).rejects.toThrow('kept changing');
		expect(tries).toBe(3);
		expect(state.copies).toEqual([]);
	});

	it('merges duplicate files (two devices creating the file at once) into one', async () => {
		const { state, store } = memoryRemote();
		const a = device();
		const b = device();
		await a.edit((l) => addFolder(l, { name: 'A', parentId: null }, tick(), 'fa'));
		await b.edit((l) => addFolder(l, { name: 'B', parentId: null }, tick(), 'fb'));
		state.copies = [JSON.stringify(snapshot(await a.lib(), tick())), JSON.stringify(snapshot(await b.lib(), tick()))];
		await a.sync(store);
		expect(state.copies).toHaveLength(1);
		expect([...(await a.lib()).folders.keys()].sort()).toEqual(['fa', 'fb']);
	});

	it('refuses a file that isn’t this app’s', async () => {
		const { state, store } = memoryRemote();
		state.copies = ['{"hello":"world"}'];
		await expect(device().sync(store)).rejects.toThrow(/exported from this app/);
	});
});

describe('syncing tags', () => {
	const tagNames = (lib: Library, id: string) => tagsOf(lib, lib.bookmarks.get(id)!).map((t) => t.name);

	/** Two devices that both have one bookmark, synced. */
	async function pair() {
		const { state, store } = memoryRemote();
		const a = device();
		const b = device();
		await a.edit((l) => ensureUnsorted(l));
		await a.edit((l) => addBookmark(l, { url: 'https://one.test/', folderId: UNSORTED_ID }, tick(), 'one'));
		await a.sync(store);
		await b.sync(store);
		return { state, store, a, b };
	}

	it('keeps tags added to one bookmark on two devices before either synced', async () => {
		const { store, a, b } = await pair();
		await a.edit((l) => tagBookmarks(l, ['one'], 'Recipes', tick()));
		await b.edit((l) => tagBookmarks(l, ['one'], 'Travel', tick()));
		await a.sync(store);
		await b.sync(store);
		await a.sync(store);
		expect(tagNames(await a.lib(), 'one')).toEqual(['Recipes', 'Travel']);
		expect(tagNames(await b.lib(), 'one')).toEqual(['Recipes', 'Travel']);
	});

	it('keeps a tag taken off on one device while the other edits the bookmark later', async () => {
		const { store, a, b } = await pair();
		await a.edit((l) => tagBookmarks(l, ['one'], 'Recipes', tick()));
		await a.sync(store);
		await b.sync(store);
		const id = findTag(await a.lib(), 'Recipes')!.id;
		await a.edit((l) => untagBookmarks(l, ['one'], id, tick()));
		await b.edit((l) => editBookmark(l, 'one', { title: 'Edited on B' }, tick()));
		await a.sync(store);
		await b.sync(store);
		await a.sync(store);
		for (const lib of [await a.lib(), await b.lib()]) {
			expect(tagNames(lib, 'one')).toEqual([]);
			expect(lib.bookmarks.get('one')!.title).toBe('Edited on B');
		}
	});

	it('makes one tag of a name both devices made, and carries a rename', async () => {
		const { store, a, b } = await pair();
		await a.edit((l) => tagBookmarks(l, ['one'], 'Recipes', tick()));
		await b.edit((l) => tagBookmarks(l, ['one'], 'recipes', tick()));
		await a.sync(store);
		await b.sync(store);
		expect(liveTags(await b.lib())).toHaveLength(1);
		const id = liveTags(await b.lib())[0]!.id;
		await b.edit((l) => renameTag(l, id, 'Cooking', tick()));
		await b.sync(store);
		await a.sync(store);
		expect(tagNames(await a.lib(), 'one')).toEqual(['Cooking']);
	});

	it('keeps a tag merge on one device and an unrelated edit to the same bookmark on the other', async () => {
		const { store, a, b } = await pair();
		await a.edit((l) => tagBookmarks(l, ['one'], 'Recipes', tick()));
		await a.edit((l) => tagBookmarks(l, ['one'], 'Cooking', tick()));
		await a.edit((l) => untagBookmarks(l, ['one'], findTag(l, 'Cooking')!.id, tick()));
		await a.sync(store);
		await b.sync(store);
		const from = findTag(await a.lib(), 'Recipes')!.id;
		const into = findTag(await a.lib(), 'Cooking')!.id;
		await a.edit((l) => mergeTags(l, from, into, tick()));
		await b.edit((l) => editBookmark(l, 'one', { title: 'Edited on B' }, tick()));
		await a.sync(store);
		await b.sync(store);
		await a.sync(store);
		for (const lib of [await a.lib(), await b.lib()]) {
			expect(tagNames(lib, 'one')).toEqual(['Cooking']);
			expect(liveTags(lib).map((t) => t.name)).toEqual(['Cooking']);
			expect(lib.bookmarks.get('one')!.title).toBe('Edited on B');
		}
	});

	it('writes the file back when it lacks a tag that only a merge brings', async () => {
		const { state, store, a, b } = await pair();
		await a.edit((l) => tagBookmarks(l, ['one'], 'Recipes', tick()));
		// B's edit is newer, so the file would keep B's copy whole without the tag merge.
		await b.edit((l) => editBookmark(l, 'one', { title: 'B' }, tick()));
		await b.sync(store);
		const writes = state.writes;
		await a.sync(store);
		expect(state.writes).toBe(writes + 1);
		await b.sync(store);
		expect(tagNames(await b.lib(), 'one')).toEqual(['Recipes']);
		// Now both agree: another pass writes nothing.
		const settled = state.writes;
		await a.sync(store);
		await b.sync(store);
		expect(state.writes).toBe(settled);
	});
});

describe('large removals', () => {
	/** Two devices sharing `n` bookmarks in Unsorted, ids b0, b1… */
	async function shared(n: number) {
		const remote = memoryRemote();
		const a = device();
		const b = device();
		await a.edit((l) => ensureUnsorted(l));
		for (let i = 0; i < n; i++) await a.edit((l) => addBookmark(l, { url: `https://${i}.test/`, folderId: UNSORTED_ID }, tick(), `b${i}`));
		await a.sync(remote.store);
		await b.sync(remote.store);
		return { remote, a, b };
	}
	const liveCount = (lib: Library) => [...lib.bookmarks.values()].filter((x) => !x.deleted && !x.trashed).length;

	it('asks first only when both many and a large share would go', () => {
		expect(isLargeRemoval(24, 24)).toBe(false);
		expect(isLargeRemoval(25, 125)).toBe(true);
		expect(isLargeRemoval(25, 126)).toBe(false);
	});

	it('holds back a sync that would delete most bookmarks here, saving nothing on either side', async () => {
		const { remote, a, b } = await shared(30);
		for (let i = 0; i < 26; i++) await a.edit((l) => deleteBookmark(l, `b${i}`, tick()));
		await a.sync(remote.store);
		const writes = remote.state.writes;
		const held = await b.sync(remote.store).catch((e: unknown) => e);
		expect(held).toBeInstanceOf(LargeRemoval);
		expect(held).toMatchObject({ removed: 26, total: 30 });
		expect((held as LargeRemoval).keep.bookmarks).toHaveLength(26);
		expect(liveCount(await b.lib())).toBe(30);
		expect(remote.state.writes).toBe(writes);

		await b.sync(remote.store, { allowRemovals: true });
		expect(liveCount(await b.lib())).toBe(4);
	});

	it('counts bookmarks taken away by trashing their folder, and keeping brings the folder back everywhere', async () => {
		const remote = memoryRemote();
		const a = device();
		const b = device();
		await a.edit((l) => ensureUnsorted(l));
		await a.edit((l) => addFolder(l, { name: 'Work', parentId: null }, tick(), 'work'));
		for (let i = 0; i < 25; i++) await a.edit((l) => addBookmark(l, { url: `https://${i}.test/`, folderId: 'work' }, tick(), `b${i}`));
		await a.sync(remote.store);
		await b.sync(remote.store);
		await a.edit((l) => trashFolder(l, 'work', tick()));
		await a.sync(remote.store);
		const held = (await b.sync(remote.store).catch((e: unknown) => e)) as LargeRemoval;
		expect(held).toMatchObject({ removed: 25, total: 25 });
		expect(held.keep.folders.map((f) => f.id)).toEqual(['work']);
		expect(held.keep.bookmarks).toEqual([]);

		await b.edit(() => keepRemoved(held.keep, tick()));
		await b.sync(remote.store);
		await a.sync(remote.store);
		expect((await a.lib()).folders.get('work')!.trashed).toBeNull();
	});

	it('lets small removals through', async () => {
		const { remote, a, b } = await shared(30);
		for (let i = 0; i < 24; i++) await a.edit((l) => deleteBookmark(l, `b${i}`, tick()));
		await a.sync(remote.store);
		await b.sync(remote.store);
		expect(liveCount(await b.lib())).toBe(6);
	});
});

describe('a cloud file in an older format', () => {
	it('is written again in the current format, erasing what its tombstones held', async () => {
		const D = '2026-12-17T11:00:00.000Z';
		const remote = memoryRemote();
		const gone = { format: 5, id: 'b1', url: 'https://secret.test/', pageTitle: 'Secret', title: '', notes: 'private', folderId: 'unsorted', tags: {}, order: 1, image: '', icon: '', created: D, updated: D, trashed: null, deleted: D };
		remote.state.copies = [JSON.stringify({ app: 'bookmark-manager', format: 5, exported: D, folders: [], bookmarks: [gone] })];
		const a = device();
		await a.sync(remote.store);
		expect(remote.state.writes).toBe(1);
		expect(remote.state.copies[0]).not.toContain('secret');
		expect(JSON.parse(remote.state.copies[0]!).format).toBe(FORMAT);
		// Once current, an unchanged file isn't written again.
		await a.sync(remote.store);
		expect(remote.state.writes).toBe(1);
	});
});
