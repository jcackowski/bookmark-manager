import { describe, expect, it } from 'vitest';
import { addBookmark, applyChange, editBookmark, emptyLibrary, ensureUnsorted, trashBookmark, type Library } from '#lib/core/library.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';
import { wantingPages } from '#lib/ui/page-finder.svelte.ts';

const NOW = '2026-12-18T00:00:00.000Z';

function lib(): Library {
	let l = emptyLibrary();
	l = applyChange(l, ensureUnsorted(l));
	const add = (url: string, at: string, id: string) => (l = applyChange(l, addBookmark(l, { url, folderId: UNSORTED_ID }, at, id)));
	add('https://old.test/', '2026-12-01T00:00:00.000Z', 'old');
	add('https://new.test/', '2026-12-10T00:00:00.000Z', 'new');
	add('https://pic.test/', '2026-12-05T00:00:00.000Z', 'pic');
	add('https://bin.test/', '2026-12-06T00:00:00.000Z', 'bin');
	add('https://done.test/', '2026-12-07T00:00:00.000Z', 'done');
	l = applyChange(l, editBookmark(l, 'pic', { image: 'https://pic.test/i.png' }, NOW));
	l = applyChange(l, editBookmark(l, 'done', { image: 'https://done.test/i.png', pageTitle: 'Done' }, NOW));
	l = applyChange(l, trashBookmark(l, 'bin', NOW));
	return l;
}

describe('wantingPages', () => {
	it('lists bookmarks missing an image or a title, newest first, leaving out Trash', () => {
		expect(wantingPages(lib(), {}, NOW).map((b) => b.id)).toEqual(['new', 'pic', 'old']);
	});

	it('counts an icon as a picture, so a titled bookmark with one is not read again', () => {
		let l = lib();
		l = applyChange(l, editBookmark(l, 'old', { icon: 'https://old.test/icon.png', pageTitle: 'Old' }, NOW));
		expect(wantingPages(l, {}, NOW).map((b) => b.id)).toEqual(['new', 'pic']);
	});

	it('skips pages read in the last 30 days, and reads them again after', () => {
		expect(wantingPages(lib(), { new: '2026-12-01T00:00:00.000Z' }, NOW).map((b) => b.id)).toEqual(['pic', 'old']);
		expect(wantingPages(lib(), { new: '2026-11-01T00:00:00.000Z' }, NOW).map((b) => b.id)).toEqual(['new', 'pic', 'old']);
	});
});
