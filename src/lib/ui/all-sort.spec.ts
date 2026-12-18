import { describe, expect, it } from 'vitest';
import { ALL_SORTS, allSortFrom } from '#lib/ui/all-sort.svelte.ts';

describe('All bookmarks sort', () => {
	it('offers every sort but Manual', () => {
		expect(ALL_SORTS).toEqual(['date-desc', 'date-asc', 'name-asc', 'name-desc']);
	});

	it('keeps a sort it offers, and falls back to newest first for anything else', () => {
		expect(allSortFrom('name-asc')).toBe('name-asc');
		expect(allSortFrom('manual')).toBe('date-desc');
		expect(allSortFrom('nonsense')).toBe('date-desc');
		expect(allSortFrom(null)).toBe('date-desc');
	});
});
