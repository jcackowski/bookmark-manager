import { describe, expect, it } from 'vitest';
import { allBookmarks, applyChange, bookmarksIn, bookmarksTagged, emptyLibrary, ensureUnsorted, expireTrash, findTag, folderPath, liveTags, trashContents } from '#lib/core/library.ts';
import { DEFAULT_COUNT, placeholderExport } from '#lib/core/placeholder.ts';
import { readExport } from '#lib/core/transfer.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';

const NOW = '2026-12-17T12:00:00.000Z';

function imported(count?: number) {
	const read = readExport(JSON.stringify(placeholderExport(NOW, count)));
	const empty = emptyLibrary();
	return { ...read, lib: applyChange(applyChange(empty, ensureUnsorted(empty)), read.change) };
}

describe('placeholderExport', () => {
	it('is a file the app imports whole', () => {
		const { change, invalid } = imported();
		expect(invalid).toBe(0);
		expect(change.bookmarks).toHaveLength(DEFAULT_COUNT);
		for (const list of [change.folders, change.bookmarks, change.tags!]) expect(new Set(list.map((r) => r.id)).size).toBe(list.length);
	});

	it('is the same each time, and a bigger one starts with the same bookmarks', () => {
		expect(placeholderExport(NOW)).toEqual(placeholderExport(NOW));
		expect(placeholderExport(NOW, 1000).bookmarks.slice(0, DEFAULT_COUNT)).toEqual(placeholderExport(NOW).bookmarks);
	});

	it('fills every kind of view, and leaves an empty folder and an unused tag', () => {
		const { lib } = imported();
		const paths = [...lib.folders.values()].map((f) => folderPath(lib, f.id));
		expect(paths).toContain('Development / Frontend / Frameworks / Svelte / Components / Drag and drop / Touch support');
		expect(bookmarksIn(lib, UNSORTED_ID).length).toBeGreaterThan(10);
		expect(allBookmarks(lib, 'date-desc').length).toBeGreaterThan(300);
		const someday = [...lib.folders.values()].find((f) => f.name === 'Someday')!;
		expect(bookmarksIn(lib, someday.id)).toEqual([]);
		expect(bookmarksTagged(lib, findTag(lib, 'unused')!.id, 'date-desc')).toEqual([]);
		expect(liveTags(lib).length).toBeGreaterThan(40);
	});

	it('has a Trash with folders and bookmarks, none old enough to be deleted for good', () => {
		const { lib } = imported();
		const trash = trashContents(lib);
		expect(trash.folders.length).toBeGreaterThan(0);
		expect(trash.bookmarks.length).toBeGreaterThan(0);
		expect(expireTrash(lib, NOW)).toMatchObject({ folders: [], bookmarks: [] });
	});

	it('has no time after now', () => {
		const { folders, bookmarks } = placeholderExport(NOW, 2000);
		expect([...folders, ...bookmarks].filter((r) => r.updated > NOW || ('created' in r && r.created > r.updated))).toEqual([]);
	});
});
