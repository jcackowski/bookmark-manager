import { describe, expect, it } from 'vitest';
import { dropZone } from '#lib/ui/drag.svelte.ts';

describe('dropZone', () => {
	const rect = { left: 200, top: 100, width: 80, height: 40 };
	const down = (y: number) => ({ rect, x: 275, y, axis: 'y' as const });
	const across = (x: number) => ({ rect, x, y: 135, axis: 'x' as const });
	const both = { edges: true, inside: true };
	const edges = { edges: true, inside: false };
	it('splits a folder row into before, inside and after', () => {
		expect(dropZone(down(105), both)).toBe('before');
		expect(dropZone(down(120), both)).toBe('inside');
		expect(dropZone(down(135), both)).toBe('after');
	});
	it('splits a bookmark row in half', () => {
		expect(dropZone(down(119), edges)).toBe('before');
		expect(dropZone(down(121), edges)).toBe('after');
	});
	it('splits a card in columns down the middle, whatever the height of the pointer', () => {
		expect(dropZone(across(239), edges)).toBe('before');
		expect(dropZone(across(241), edges)).toBe('after');
	});
	it('takes a drop anywhere when only inside is allowed, and nowhere when nothing is', () => {
		expect(dropZone(down(101), { edges: false, inside: true })).toBe('inside');
		expect(dropZone(down(101), { edges: false, inside: false })).toBeNull();
	});
});
