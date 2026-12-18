import { describe, expect, it } from 'vitest';
import { rangeBetween, SelectionState } from '#lib/ui/selection.svelte.ts';

describe('rangeBetween', () => {
	const order = ['a', 'b', 'c', 'd'];
	it('includes both ends in either direction', () => {
		expect(rangeBetween(order, 'b', 'd')).toEqual(['b', 'c', 'd']);
		expect(rangeBetween(order, 'd', 'b')).toEqual(['b', 'c', 'd']);
	});
	it('is just the target without a start', () => {
		expect(rangeBetween(order, null, 'c')).toEqual(['c']);
		expect(rangeBetween(order, 'gone', 'c')).toEqual(['c']);
	});
});

describe('SelectionState', () => {
	it('holds one kind at a time', () => {
		const s = new SelectionState();
		s.toggle('bookmark', 'x');
		s.toggle('bookmark', 'y');
		expect([...s.ids]).toEqual(['x', 'y']);
		s.toggle('folder', 'f');
		expect(s.kind).toBe('folder');
		expect([...s.ids]).toEqual(['f']);
		expect(s.has('bookmark', 'x')).toBe(false);
	});
	it('extends from the last toggled id', () => {
		const s = new SelectionState();
		s.toggle('bookmark', 'b');
		s.extend('bookmark', ['a', 'b', 'c', 'd'], 'd');
		expect([...s.ids].sort()).toEqual(['b', 'c', 'd']);
	});
	it('counts the open item as chosen when the first click builds a choice', () => {
		const order = ['a', 'b', 'c', 'd', 'e'];
		const s = new SelectionState();
		s.extend('bookmark', order, 'd', 'b');
		expect([...s.ids].sort()).toEqual(['b', 'c', 'd']);
		s.clear();
		s.toggle('bookmark', 'c', 'a');
		expect([...s.ids].sort()).toEqual(['a', 'c']);
		s.clear();
		s.toggle('bookmark', 'a', 'a');
		expect([...s.ids]).toEqual(['a']);
	});
	it('leaves out the open item once a choice has started', () => {
		const s = new SelectionState();
		s.toggle('bookmark', 'x');
		s.toggle('bookmark', 'y', 'open');
		expect([...s.ids].sort()).toEqual(['x', 'y']);
	});
	it('keeps select mode on with nothing chosen, until cleared', () => {
		const s = new SelectionState();
		s.start('bookmark', 'x');
		s.toggle('bookmark', 'x');
		expect(s.active('bookmark')).toBe(true);
		s.clear();
		expect(s.active('bookmark')).toBe(false);
	});
});
