import { describe, expect, it } from 'vitest';
import { addBookmark, applyChange, deleteBookmark, deleteTag, emptyLibrary, ensureUnsorted, findTag, tagBookmarks, type Library } from '#lib/core/library.ts';
import { search, searchWords } from '#lib/core/search.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';

const T = '2026-12-17T12:00:00.000Z';

function lib(): Library {
	let l = applyChange(emptyLibrary(), ensureUnsorted(emptyLibrary()));
	l = applyChange(l, addBookmark(l, { url: 'https://grill.test/brisket', pageTitle: 'Smoked Brisket', folderId: UNSORTED_ID }, T, 'a'));
	l = applyChange(l, addBookmark(l, { url: 'https://tax.test/', title: 'Freelance taxes', notes: 'Quarterly estimates', folderId: UNSORTED_ID }, T, 'b'));
	return l;
}

describe('search', () => {
	it('needs every word, in any field, ignoring case', () => {
		expect(search(lib(), 'brisket').map((b) => b.id)).toEqual(['a']);
		expect(search(lib(), 'QUARTERLY taxes').map((b) => b.id)).toEqual(['b']);
		expect(search(lib(), 'grill.test').map((b) => b.id)).toEqual(['a']);
		expect(search(lib(), 'brisket taxes')).toEqual([]);
	});

	it('finds bookmarks by their tags\' names, but not by deleted tags', () => {
		let l = lib();
		l = applyChange(l, tagBookmarks(l, ['b'], 'Money matters', T));
		expect(search(l, 'money').map((b) => b.id)).toEqual(['b']);
		expect(search(l, 'matters freelance').map((b) => b.id)).toEqual(['b']);
		l = applyChange(l, deleteTag(l, findTag(l, 'Money matters')!.id, T));
		expect(search(l, 'money')).toEqual([]);
	});

	it('finds nothing for an empty search, and skips deleted bookmarks', () => {
		expect(searchWords('   ')).toEqual([]);
		expect(search(lib(), '')).toEqual([]);
		const l = lib();
		expect(search(applyChange(l, deleteBookmark(l, 'a', T)), 'brisket')).toEqual([]);
	});
});
