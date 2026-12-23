import { describe, expect, it } from 'vitest';
import { CARD_MIN, columnsFor, DISPLAY_DEFAULT, displayFrom } from '#lib/ui/display.svelte.ts';

describe('displayFrom', () => {
	it('is a list with tags, no notes and cropped images when nothing is kept', () => {
		expect(displayFrom(null)).toEqual({ layout: 'list', notes: false, tags: true, columns: 3, images: 'fill' });
	});

	it('reads kept choices back', () => {
		const kept = { layout: 'grid', notes: true, tags: false, columns: 5, images: 'fit' };
		expect(displayFrom(JSON.stringify(kept))).toEqual(kept);
	});

	it('takes the default for each choice that is missing or not offered, and keeps the others', () => {
		expect(displayFrom('{"notes":true}')).toEqual({ ...DISPLAY_DEFAULT, notes: true });
		expect(displayFrom('{"layout":"masonry","notes":"yes","tags":false,"other":1}')).toEqual({ ...DISPLAY_DEFAULT, tags: false });
	});

	it('takes only a whole number of columns from 1 to 6', () => {
		for (const bad of [0, 7, 2.5, '4', null]) expect(displayFrom(JSON.stringify({ columns: bad })).columns).toBe(3);
		expect(displayFrom('{"columns":6}').columns).toBe(6);
	});

	it('takes the defaults for anything that is not an object of choices', () => {
		for (const bad of ['', 'nonsense', 'null', '3', '"list"', '[]']) expect(displayFrom(bad)).toEqual(DISPLAY_DEFAULT);
	});
});

describe('columnsFor', () => {
	it('shows as many columns as fit, up to the most asked for', () => {
		expect(columnsFor(1150, 3)).toBe(3);
		expect(columnsFor(1150, 6)).toBe(6);
		expect(columnsFor(CARD_MIN * 4 - 1, 6)).toBe(3);
		expect(columnsFor(CARD_MIN * 4, 6)).toBe(4);
		expect(columnsFor(1150, 1)).toBe(1);
	});

	it('shows two on a phone, one where only one fits, and never none', () => {
		expect(columnsFor(390, 3)).toBe(2);
		expect(columnsFor(320, 3)).toBe(1);
		expect(columnsFor(0, 3)).toBe(1);
	});
});
