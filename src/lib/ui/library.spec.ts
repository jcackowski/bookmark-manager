import { afterEach, describe, expect, it } from 'vitest';
import { browserCoordinator } from '#lib/core/coordinate.ts';
import type { Folder } from '#lib/core/folder.ts';
import { memoryFolder } from '#lib/core/folder-memory.ts';
import { emptyLibrary, findByUrl, savePage } from '#lib/core/library.ts';
import { saveChange } from '#lib/core/store.ts';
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
});
