import { afterEach, describe, expect, it } from 'vitest';
import { browserCoordinator } from '#lib/core/coordinate.ts';
import type { Folder } from '#lib/core/folder.ts';
import { memoryFolder } from '#lib/core/folder-memory.ts';
import { editBookmark, emptyLibrary, findByUrl, savePage } from '#lib/core/library.ts';
import { saveChange } from '#lib/core/store.ts';
import { snapshot, type RemoteStore } from '#lib/core/sync.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';
import type { Platform } from '#lib/platform.ts';
import { LibraryState } from './library.svelte.ts';

const page = { url: 'https://a.test/', title: 'A' };
const other = browserCoordinator('bookmark-manager');
const saveElsewhere = (folder: Folder) => saveChange(folder, other, savePage(emptyLibrary(), page, UNSORTED_ID, new Date().toISOString(), 'a').change);
const platformWith = (folder: Folder) => ({ folder: async () => folder }) as unknown as Platform;

let stop = () => {};
afterEach(() => stop());

describe('LibraryState', () => {
	it('knows a bookmark another page saved while it was loading', async () => {
		const folder = memoryFolder();
		const list = folder.list.bind(folder);
		// The bookmarks are listed, and only then does the other page save.
		folder.list = async (path) => {
			const entries = await list(path);
			if (path === 'bookmarks') {
				await saveElsewhere(folder);
				await new Promise((done) => setTimeout(done, 20));
			}
			return entries;
		};
		const lib = new LibraryState(platformWith(folder));
		stop = await lib.open();
		expect(lib.phase).toBe('ready');
		expect(findByUrl(lib.library, page.url)?.id).toBe('a');
	});

	it('reads a bookmark it has not heard of yet, and has none for an id that is not there', async () => {
		const folder = memoryFolder();
		const lib = new LibraryState(platformWith(folder));
		stop = await lib.open();
		await saveElsewhere(folder);
		expect((await lib.bookmark('a'))?.url).toBe(page.url);
		expect(await lib.bookmark('missing')).toBeUndefined();
	});

	/** A page holding bookmark `a`, and a cloud file that has bookmark `b` to bring in. */
	async function aboutToSync() {
		const folder = memoryFolder();
		const lib = new LibraryState(platformWith(folder));
		stop = await lib.open();
		await saveElsewhere(folder);
		await lib.bookmark('a');
		const theirs = savePage(emptyLibrary(), { url: 'https://b.test/', title: 'B' }, UNSORTED_ID, new Date().toISOString(), 'b').change;
		let file = JSON.stringify(snapshot({ ...emptyLibrary(), bookmarks: new Map(theirs.bookmarks.map((b) => [b.id, b])) }, new Date().toISOString()));
		const remote: RemoteStore = { read: async () => [file], write: async (text) => void (file = text) };
		return { folder, lib, remote };
	}

	it('keeps a bookmark saved here while a sync brings others in', async () => {
		const { folder, lib, remote } = await aboutToSync();
		const list = folder.list.bind(folder);
		// Once the sync has saved what it brought in, the folder is listed again, and only then is the page saved.
		folder.list = async (path) => {
			const entries = await list(path);
			if (path === 'bookmarks' && entries.some((e) => e.name === 'b.json') && !lib.library.bookmarks.has('c')) {
				await lib.apply((l, now) => savePage(l, { url: 'https://c.test/', title: 'C' }, UNSORTED_ID, now, 'c').change);
			}
			return entries;
		};
		await lib.sync(remote);
		expect([...lib.library.bookmarks.keys()].sort()).toEqual(['a', 'b', 'c']);
	});

	it('keeps an edit made here while a sync, or a save in another page, is being read in', async () => {
		const { folder, lib, remote } = await aboutToSync();
		const read = folder.read.bind(folder);
		const title = (to: string) => lib.apply((l, now) => editBookmark(l, 'a', { title: to }, now));
		/** Edits `a` just after its file has been read, once `ready`. */
		const editAfterRead = (to: string, ready: () => Promise<boolean>) => {
			let done = false;
			folder.read = async (path) => {
				const text = await read(path);
				if (path === 'bookmarks/a.json' && !done && (await ready())) {
					done = true;
					await new Promise((r) => setTimeout(r, 2));
					await title(to);
				}
				return text;
			};
		};
		editAfterRead('During the sync', async () => (await folder.list('bookmarks')).some((e) => e.name === 'b.json'));
		await lib.sync(remote);
		expect(lib.library.bookmarks.get('a')?.title).toBe('During the sync');

		editAfterRead('During the other save', async () => true);
		other.announce([{ kind: 'bookmark', id: 'a' }]);
		await new Promise((r) => setTimeout(r, 50));
		expect(lib.library.bookmarks.get('a')?.title).toBe('During the other save');
	});
});
