import { describe, expect, it } from 'vitest';
import { cleanTagName, mergeMarks, newTagId, tagKey, withMergedTags } from '#lib/core/tags.ts';
import type { BookmarkRecord } from '#lib/core/types.ts';

const T1 = '2026-12-17T12:00:00.000Z';
const T2 = '2026-12-17T13:00:00.000Z';

describe('tag names', () => {
	it('tidies spaces, and compares names ignoring case', () => {
		expect(cleanTagName('  slow   cooking ')).toBe('slow cooking');
		expect(tagKey('Slow  Cooking')).toBe(tagKey('slow cooking'));
		expect(tagKey('Recipes')).not.toBe(tagKey('Recipe'));
	});
});

describe('newTagId', () => {
	it('gives the same name the same id everywhere, whatever its case', () => {
		const none = () => false;
		expect(newTagId('Recipes', none)).toBe(newTagId(' recipes ', none));
		expect(newTagId('Recipes', none)).not.toBe(newTagId('Travel', none));
		expect(newTagId('Recipes', none)).toMatch(/^t-[0-9a-f]+$/);
		expect(newTagId('日本', none)).toMatch(/^t-[0-9a-f]+$/);
	});

	it('adds a number when the id is taken', () => {
		const base = newTagId('Recipes', () => false);
		expect(newTagId('Recipes', (id) => id === base)).toBe(`${base}-2`);
		expect(newTagId('Recipes', (id) => id === base || id === `${base}-2`)).toBe(`${base}-3`);
	});
});

describe('mergeMarks', () => {
	it('keeps every tag from both, each at its later mark', () => {
		const a = { ta: { on: true, at: T1 }, tb: { on: true, at: T2 } };
		const b = { tb: { on: false, at: T1 }, tc: { on: true, at: T1 } };
		expect(mergeMarks(a, b)).toEqual({ ta: { on: true, at: T1 }, tb: { on: true, at: T2 }, tc: { on: true, at: T1 } });
	});

	it('is the same either way round, and a tie takes the tag off', () => {
		const a = { t: { on: true, at: T1 } };
		const b = { t: { on: false, at: T1 } };
		expect(mergeMarks(a, b)).toEqual({ t: { on: false, at: T1 } });
		expect(JSON.stringify(mergeMarks(b, a))).toBe(JSON.stringify(mergeMarks(a, b)));
		expect(Object.keys(mergeMarks({ z: a.t }, { a: a.t }))).toEqual(['a', 'z']);
	});
});

describe('withMergedTags', () => {
	it('gives a bookmark deleted for good no tags from the other copy', () => {
		const at = '2026-12-17T12:00:00.000Z';
		const live = { id: 'b', deleted: null, tags: { 't-1': { on: true, at } } } as unknown as BookmarkRecord;
		const gone = { id: 'b', deleted: at, tags: {} } as unknown as BookmarkRecord;
		expect(withMergedTags(gone, live).tags).toEqual({});
		expect(withMergedTags(live, gone).tags).toEqual(live.tags);
	});
});
