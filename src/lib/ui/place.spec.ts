import { describe, expect, it } from 'vitest';
import { place } from '#lib/ui/place.ts';

const view = { width: 1000, height: 800 };
const size = { width: 200, height: 300 };

describe('place', () => {
	it('opens down and right from a point with room', () => {
		expect(place(size, { kind: 'point', x: 100, y: 100 }, view)).toEqual({ left: 100, top: 100, origin: 'top left' });
	});

	it('flips left and up from a point near the bottom right corner', () => {
		expect(place(size, { kind: 'point', x: 950, y: 700 }, view)).toEqual({ left: 750, top: 400, origin: 'bottom right' });
	});

	it('lines up with the right edge of a button, below it', () => {
		const rect = { left: 560, top: 100, right: 600, bottom: 132 };
		expect(place(size, { kind: 'below', rect }, view)).toEqual({ left: 400, top: 136, origin: 'top right' });
	});

	it('opens above a button near the bottom, and from its left edge near the left of the window', () => {
		const rect = { left: 10, top: 700, right: 50, bottom: 732 };
		expect(place(size, { kind: 'below', rect }, view)).toEqual({ left: 10, top: 396, origin: 'bottom left' });
	});

	it('puts a submenu beside its item, or on the other side when there is no room', () => {
		const rect = { left: 300, top: 200, right: 500, bottom: 232 };
		expect(place(size, { kind: 'beside', rect }, view).left).toBe(500);
		const right = { left: 700, top: 200, right: 900, bottom: 232 };
		expect(place(size, { kind: 'beside', rect: right }, view)).toMatchObject({ left: 500, origin: 'top right' });
	});

	it('keeps the menu inside the margins when the window is small', () => {
		const small = place(size, { kind: 'point', x: 150, y: 150 }, { width: 320, height: 320 });
		expect(small.left).toBeGreaterThanOrEqual(8);
		expect(small.left + size.width).toBeLessThanOrEqual(312);
		expect(small.top).toBe(8);
	});
});
