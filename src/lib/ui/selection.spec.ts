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
	it('lets go of a range when the last one toggled was let go', () => {
		const order = ['a', 'b', 'c', 'd', 'e'];
		const s = new SelectionState();
		s.set('bookmark', order);
		s.toggle('bookmark', 'b');
		s.extend('bookmark', order, 'd');
		expect([...s.ids].sort()).toEqual(['a', 'e']);
		// The range becomes the anchor, still letting go.
		s.extend('bookmark', order, 'e');
		expect([...s.ids]).toEqual(['a']);
	});
	it('chooses a range when the last one toggled was chosen, keeping what is chosen inside it', () => {
		const order = ['a', 'b', 'c', 'd'];
		const s = new SelectionState();
		s.toggle('bookmark', 'c');
		s.toggle('bookmark', 'a');
		s.extend('bookmark', order, 'd');
		expect([...s.ids].sort()).toEqual(['a', 'b', 'c', 'd']);
	});
	it('chooses when nothing is chosen, even after letting go of the last one', () => {
		const order = ['a', 'b', 'c'];
		const s = new SelectionState();
		s.toggle('bookmark', 'a');
		s.toggle('bookmark', 'a');
		s.extend('bookmark', order, 'c');
		expect([...s.ids]).toEqual(['c']);
	});
	it('chooses just the target when the anchor is out of view', () => {
		const s = new SelectionState();
		s.toggle('bookmark', 'x');
		s.toggle('bookmark', 'gone');
		s.toggle('bookmark', 'gone');
		s.extend('bookmark', ['a', 'b', 'x'], 'b');
		expect([...s.ids].sort()).toEqual(['b', 'x']);
	});
	it('previews only the ids a Shift-click would change, and which way', () => {
		const order = ['a', 'b', 'c', 'd'];
		const s = new SelectionState();
		s.toggle('bookmark', 'c');
		s.toggle('bookmark', 'a');
		expect(s.preview('bookmark', order, 'd')).toEqual({ ids: new Set(['b', 'd']), choose: true });
		s.toggle('bookmark', 'a');
		expect(s.preview('bookmark', order, 'd')).toEqual({ ids: new Set(['c']), choose: false });
		s.extend('bookmark', order, 'd');
		expect([...s.ids]).toEqual([]);
	});
	it('previews from the open item when nothing is chosen', () => {
		const s = new SelectionState();
		expect(s.preview('bookmark', ['a', 'b', 'c'], 'c', 'a')).toEqual({ ids: new Set(['a', 'b', 'c']), choose: true });
	});
});
