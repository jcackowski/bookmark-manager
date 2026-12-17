import { describe, expect, it } from 'vitest';
import { checkBookmark, checkFolder, checkUrl } from '#lib/core/validate.ts';

const T = '2026-12-17T12:00:00.000Z';
const folder = { format: 1, id: 'f1', name: 'Work', parentId: null, order: 0, updated: T, deleted: null };
const bookmark = { format: 1, id: 'b1', url: 'https://example.com/', pageTitle: 'Example', title: '', description: '', folderId: 'f1', tags: [], created: T, updated: T, deleted: null };

describe('checkFolder', () => {
	it('keeps exactly the fields of a folder', () => {
		expect(checkFolder({ ...folder, extra: 1 }, 'f1')).toEqual(folder);
	});

	it('refuses another format, a wrong file name, an empty name and a folder inside itself', () => {
		expect(() => checkFolder({ ...folder, format: 2 })).toThrow(/another version/);
		expect(() => checkFolder(folder, 'other')).toThrow(/file name/);
		expect(() => checkFolder({ ...folder, name: '  ' })).toThrow(/name is empty/);
		expect(() => checkFolder({ ...folder, parentId: 'f1' })).toThrow(/inside itself/);
		expect(() => checkFolder({ ...folder, id: 'Bad Id' })).toThrow(/valid id/);
		expect(() => checkFolder({ ...folder, updated: 'yesterday' })).toThrow(/date and time/);
		expect(() => checkFolder([])).toThrow(/not an object/);
	});
});

describe('checkBookmark', () => {
	it('keeps exactly the fields of a bookmark', () => {
		expect(checkBookmark({ ...bookmark, extra: 1 }, 'b1')).toEqual(bookmark);
	});

	it('refuses addresses that are not http or https, and bad tags', () => {
		expect(() => checkBookmark({ ...bookmark, url: 'javascript:alert(1)' })).toThrow(/only http and https/);
		expect(() => checkBookmark({ ...bookmark, url: 'not a url' })).toThrow(/not a web address/);
		expect(() => checkBookmark({ ...bookmark, tags: ['ok', 'Not OK'] })).toThrow(/tags\[1\]/);
		expect(() => checkBookmark({ ...bookmark, tags: 'x' })).toThrow(/not a list/);
	});

	it('refuses text past the length limits', () => {
		expect(() => checkBookmark({ ...bookmark, title: 'x'.repeat(2001) })).toThrow(/longer than 2000/);
		expect(checkBookmark({ ...bookmark, description: 'x'.repeat(10_000) }).description).toHaveLength(10_000);
	});
});

describe('checkUrl', () => {
	it('accepts http and https', () => {
		expect(checkUrl('http://a.test/x?y=1')).toBe('http://a.test/x?y=1');
	});
});
