import { describe, expect, it } from 'vitest';
import { fitWidth, maxWidth, SIDEBAR_MIN } from '#lib/ui/sidebar.svelte.ts';

describe('sidebar width', () => {
	it('allows up to 40% of the window', () => {
		expect(maxWidth(1440)).toBe(576);
		expect(fitWidth(900, 1440)).toBe(576);
	});

	it('never goes below the minimum, even in a narrow window', () => {
		expect(fitWidth(120, 1440)).toBe(SIDEBAR_MIN);
		expect(maxWidth(400)).toBe(SIDEBAR_MIN);
		expect(fitWidth(300, 400)).toBe(SIDEBAR_MIN);
	});

	it('keeps a width that fits', () => {
		expect(fitWidth(312.4, 1440)).toBe(312);
	});
});
