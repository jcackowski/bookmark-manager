import { describe, expect, it } from 'vitest';
import { checkBookmark, checkFolder, checkSettings, checkTag, checkUrl } from '#lib/core/validate.ts';

const T = '2026-12-17T12:00:00.000Z';
const folder = { format: 7, id: 'f1', name: 'Work', parentId: null, order: 0, sort: 'manual', icon: null, updated: T, trashed: null, deleted: null };
const bookmark = { format: 7, id: 'b1', url: 'https://example.com/', pageTitle: 'Example', title: '', notes: '', folderId: 'f1', tags: {}, order: -5, image: '', icon: '', created: T, updated: T, trashed: null, deleted: null };

describe('checkFolder', () => {
	it('keeps exactly the fields of a folder', () => {
		expect(checkFolder({ ...folder, extra: 1 }, 'f1')).toEqual(folder);
	});

	it('refuses another format, a wrong file name, an empty name and a folder inside itself', () => {
		expect(() => checkFolder({ ...folder, format: 1 })).toThrow(/another version/);
		expect(() => checkFolder({ ...folder, sort: 'random' })).toThrow(/sort/);
		expect(() => checkFolder({ ...folder, trashed: 'soon' })).toThrow(/date and time/);
		expect(() => checkFolder(folder, 'other')).toThrow(/file name/);
		expect(() => checkFolder({ ...folder, name: '  ' })).toThrow(/name is empty/);
		expect(() => checkFolder({ ...folder, parentId: 'f1' })).toThrow(/inside itself/);
		expect(() => checkFolder({ ...folder, id: 'Bad Id' })).toThrow(/valid id/);
		expect(() => checkFolder({ ...folder, updated: 'yesterday' })).toThrow(/date and time/);
		expect(() => checkFolder([])).toThrow(/not an object/);
	});
});

describe("a folder's icon", () => {
	const icon = (value: unknown) => checkFolder({ ...folder, icon: value }).icon;

	it('keeps exactly the fields of a color or a picture, known here or not', () => {
		expect(icon({ kind: 'color', color: 'teal', extra: 1 })).toEqual({ kind: 'color', color: 'teal' });
		expect(icon({ kind: 'picture', family: 'emoji', name: 'rocket', extra: 1 })).toEqual({ kind: 'picture', family: 'emoji', name: 'rocket' });
		expect(icon({ kind: 'color', color: 'not-a-color-yet' })).toEqual({ kind: 'color', color: 'not-a-color-yet' });
	});

	it('refuses a missing icon, another kind, and names that could reach another file', () => {
		expect(() => icon(undefined)).toThrow(/not an object/);
		expect(() => icon({ kind: 'custom', id: 'x' })).toThrow(/kinds of icon/);
		expect(() => icon({ kind: 'color' })).toThrow(/icon.color/);
		expect(() => icon({ kind: 'picture', family: '..', name: 'rocket' })).toThrow(/icon.family/);
		expect(() => icon({ kind: 'picture', family: 'emoji', name: 'a/b' })).toThrow(/icon.name/);
	});
});

describe('checkBookmark', () => {
	it('keeps exactly the fields of a bookmark', () => {
		expect(checkBookmark({ ...bookmark, extra: 1 }, 'b1')).toEqual(bookmark);
	});

	it('refuses addresses that are not http or https, and bad tags', () => {
		expect(() => checkBookmark({ ...bookmark, url: 'javascript:alert(1)' })).toThrow(/Only http and https/);
		expect(() => checkBookmark({ ...bookmark, url: 'not a url' })).toThrow(/not a web address/);
		expect(() => checkBookmark({ ...bookmark, tags: { 'Not OK': { on: true, at: T } } })).toThrow(/not a valid id/);
		expect(() => checkBookmark({ ...bookmark, tags: { t1: { on: 'yes', at: T } } })).toThrow(/tags.t1.on/);
		expect(() => checkBookmark({ ...bookmark, tags: { t1: { on: true, at: 'later' } } })).toThrow(/"at"/);
		expect(() => checkBookmark({ ...bookmark, tags: ['t1'] })).toThrow(/not a set of tags/);
		expect(() => checkBookmark({ ...bookmark, tags: 'x' })).toThrow(/not a set of tags/);
	});

	it('writes tag marks in id order, so equal marks always read the same', () => {
		const tags = { tb: { on: true, at: T }, ta: { on: false, at: T, extra: 1 } };
		const checked = checkBookmark({ ...bookmark, tags });
		expect(Object.keys(checked.tags)).toEqual(['ta', 'tb']);
		expect(checked.tags.ta).toEqual({ on: false, at: T });
	});
});

describe('checkTag', () => {
	const tag = { format: 7, id: 't-1', name: 'Recipes', updated: T, deleted: null };
	it('keeps exactly the fields of a tag', () => {
		expect(checkTag({ ...tag, extra: 1 }, 't-1')).toEqual(tag);
	});

	it('refuses empty names, commas, spaces at the ends, and a wrong id', () => {
		expect(() => checkTag({ ...tag, name: '' })).toThrow(/needs a name/);
		expect(() => checkTag({ ...tag, name: 'a,b' })).toThrow(/comma/);
		expect(() => checkTag({ ...tag, name: ' a' })).toThrow(/space/);
		expect(() => checkTag({ ...tag, name: 'x'.repeat(101) })).toThrow(/longer than 100/);
		expect(() => checkTag(tag, 't-2')).toThrow(/file name/);
	});

	it('takes an empty or web preview image and a finite order', () => {
		expect(checkBookmark({ ...bookmark, image: 'https://a.test/og.png' }).image).toBe('https://a.test/og.png');
		expect(() => checkBookmark({ ...bookmark, image: 'data:image/png;base64,AA' })).toThrow(/Only http and https/);
		expect(() => checkBookmark({ ...bookmark, order: Infinity })).toThrow(/order/);
		expect(() => checkBookmark({ ...bookmark, order: undefined })).toThrow(/order/);
	});

	it('refuses text past the length limits', () => {
		expect(() => checkBookmark({ ...bookmark, title: 'x'.repeat(2001) })).toThrow(/longer than 2000/);
		expect(checkBookmark({ ...bookmark, notes: 'x'.repeat(10_000) }).notes).toHaveLength(10_000);
	});
});

describe('checkSettings', () => {
	const settings = { format: 7, id: 'settings', topFolderSort: 'name-asc', updated: T };

	it('accepts the settings record', () => {
		expect(checkSettings(settings, 'settings')).toEqual(settings);
	});

	it('refuses an unknown folder sort or another id', () => {
		expect(() => checkSettings({ ...settings, topFolderSort: 'date-desc' })).toThrow(/folder sorts/);
		expect(() => checkSettings({ ...settings, id: 'other' })).toThrow(/not "settings"/);
	});
});

describe('checkUrl', () => {
	it('accepts http and https', () => {
		expect(checkUrl('http://a.test/x?y=1')).toBe('http://a.test/x?y=1');
	});
});

describe('records deleted for good', () => {
	const D = '2026-12-18T12:00:00.000Z';
	it('accepts a tombstone that holds nothing, with no address or name', () => {
		const b = { ...bookmark, url: '', pageTitle: '', title: '', notes: '', folderId: 'unsorted', order: 0, created: D, updated: D, deleted: D };
		expect(checkBookmark(b, 'b1')).toEqual(b);
		const f = { ...folder, name: '', order: 0, updated: D, deleted: D };
		expect(checkFolder(f, 'f1')).toEqual(f);
		expect(checkTag({ format: 7, id: 't-1', name: '', updated: D, deleted: D })).toMatchObject({ name: '' });
	});

	it('refuses a tombstone that still holds what it said', () => {
		expect(() => checkBookmark({ ...bookmark, updated: D, deleted: D })).toThrow(/still holds/);
		expect(() => checkFolder({ ...folder, updated: D, deleted: D })).toThrow(/still holds/);
		expect(() => checkTag({ format: 7, id: 't-1', name: 'Recipes', updated: D, deleted: D })).toThrow(/still holds/);
	});
});
