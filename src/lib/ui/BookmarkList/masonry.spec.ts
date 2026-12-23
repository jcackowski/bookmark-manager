import { describe, expect, it } from 'vitest';
import { placeCards, tileRatio } from './masonry.ts';

const cards = (...heights: number[]) => heights.map((height, i) => ({ id: `b${i}`, height }));

describe('placeCards', () => {
	it('puts each card in the column that ends highest, the first on a tie', () => {
		const p = placeCards(cards(300, 100, 200, 100, 100), 3, null);
		expect(p.column).toEqual([0, 1, 2, 1, 1]);
		expect(p.top).toEqual([0, 0, 0, 100, 200]);
		expect(p.height).toBe(300);
	});

	it('reads left to right when columns end nearly level', () => {
		expect(placeCards(cards(210, 205, 200, 100), 3, null).column).toEqual([0, 1, 2, 0]);
	});

	it('keeps every card in its column when one grows, moving only those under it', () => {
		const before = placeCards(cards(100, 200, 100, 100), 2, null);
		expect(before.column).toEqual([0, 1, 0, 0]);
		const after = placeCards(cards(500, 200, 100, 100), 2, before);
		expect(after.column).toEqual(before.column);
		expect(after.top).toEqual([0, 0, 500, 600]);
	});

	it('moves cards that have not been in view to even the columns out', () => {
		const before = placeCards(cards(100, 100, 100, 100, 100, 100), 2, null);
		expect(before.column).toEqual([0, 1, 0, 1, 0, 1]);
		const after = placeCards(cards(400, 100, 100, 100, 100, 100), 2, before, 150);
		expect(after.column).toEqual([0, 1, 0, 1, 1, 1]);
	});

	it('leaves the cards there were in place when more are added, and evens out with the new ones', () => {
		const before = placeCards(cards(500, 100), 2, null);
		const after = placeCards(cards(500, 100, 100, 100), 2, before);
		expect(after.column).toEqual([0, 1, 1, 1]);
	});

	it('places afresh from the first card that differs, and all of them for another number of columns', () => {
		const list = cards(100, 200, 100, 100);
		const before = placeCards(cards(500, 200, 100, 100), 2, null);
		expect(before.column).toEqual([0, 1, 1, 1]);
		expect(placeCards([list[0]!, list[2]!, list[1]!, list[3]!], 2, before).column).toEqual([0, 1, 0, 1]);
		expect(placeCards(list, 3, before)).toEqual(placeCards(list, 3, null));
	});

	it('takes an empty list', () => {
		expect(placeCards([], 3, null).height).toBe(0);
	});
});

describe('tileRatio', () => {
	it("is the image's own shape, down to twice as tall as wide", () => {
		expect(tileRatio(1.5)).toBe(1.5);
		expect(tileRatio(0.6)).toBe(0.6);
		expect(tileRatio(0.1)).toBe(0.5);
	});

	it('is the usual shape until the image has one', () => {
		expect(tileRatio(undefined)).toBeCloseTo(16 / 9);
		expect(tileRatio(0)).toBeCloseTo(16 / 9);
	});
});
