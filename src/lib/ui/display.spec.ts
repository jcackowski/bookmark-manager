import { describe, expect, it } from 'vitest';
import { DISPLAY_DEFAULT, displayFrom } from '#lib/ui/display.svelte.ts';

describe('displayFrom', () => {
	it('is a list with tags and no notes when nothing is kept', () => {
		expect(displayFrom(null)).toEqual({ layout: 'list', notes: false, tags: true });
	});

	it('reads kept choices back', () => {
		const kept = { layout: 'compact', notes: true, tags: false };
		expect(displayFrom(JSON.stringify(kept))).toEqual(kept);
	});

	it('takes the default for each choice that is missing or not offered, and keeps the others', () => {
		expect(displayFrom('{"notes":true}')).toEqual({ ...DISPLAY_DEFAULT, notes: true });
		expect(displayFrom('{"layout":"masonry","notes":"yes","tags":false,"other":1}')).toEqual({ ...DISPLAY_DEFAULT, tags: false });
	});

	it('takes the defaults for anything that is not an object of choices', () => {
		for (const bad of ['', 'nonsense', 'null', '3', '"list"', '[]']) expect(displayFrom(bad)).toEqual(DISPLAY_DEFAULT);
	});
});
