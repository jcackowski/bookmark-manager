import { describe, expect, it } from 'vitest';
import { dropZone } from '#lib/ui/drag.svelte.ts';

describe('dropZone', () => {
	const rect = { top: 100, height: 40 };
	it('splits a folder row into before, inside and after', () => {
		const both = { edges: true, inside: true };
		expect(dropZone(rect, 105, both)).toBe('before');
		expect(dropZone(rect, 120, both)).toBe('inside');
		expect(dropZone(rect, 135, both)).toBe('after');
	});
	it('splits a bookmark row in half', () => {
		const edges = { edges: true, inside: false };
		expect(dropZone(rect, 119, edges)).toBe('before');
		expect(dropZone(rect, 121, edges)).toBe('after');
	});
	it('takes a drop anywhere when only inside is allowed, and nowhere when nothing is', () => {
		expect(dropZone(rect, 101, { edges: false, inside: true })).toBe('inside');
		expect(dropZone(rect, 101, { edges: false, inside: false })).toBeNull();
	});
});
