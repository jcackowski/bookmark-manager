import { describe, expect, it } from 'vitest';
import { LIST_SORTS, listSortFrom } from '#lib/ui/device-sort.svelte.ts';

describe('All bookmarks and Trash sort', () => {
	it('offers every sort but Manual', () => {
		expect(LIST_SORTS).toEqual(['date-desc', 'date-asc', 'name-asc', 'name-desc']);
	});

	it('keeps a sort it offers, and falls back to newest first for anything else', () => {
		expect(listSortFrom('name-asc')).toBe('name-asc');
		expect(listSortFrom('manual')).toBe('date-desc');
		expect(listSortFrom('nonsense')).toBe('date-desc');
		expect(listSortFrom(null)).toBe('date-desc');
	});
});
