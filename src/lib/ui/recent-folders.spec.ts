import { beforeEach, describe, expect, it, vi } from 'vitest';
import { addFolder, applyChange, emptyLibrary, trashFolder, type Library } from '#lib/core/library.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';
import { recentFolders, rememberFolder } from '#lib/ui/recent-folders.ts';

const T = '2026-12-01T00:00:00.000Z';

function withFolders(...ids: string[]): Library {
	return ids.reduce((l, id) => applyChange(l, addFolder(l, { name: id, parentId: null }, T, id)), emptyLibrary());
}

describe('recent folders', () => {
	const kept = new Map<string, string>();

	beforeEach(() => {
		kept.clear();
		vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
		return () => vi.unstubAllGlobals();
	});

	it('lists the last three chosen, newest first, each once', () => {
		const lib = withFolders('a', 'b', 'c', 'd');
		for (const id of ['a', 'b', 'c', 'd', 'b']) rememberFolder(id);
		expect(recentFolders(lib)).toEqual(['b', 'd', 'c']);
	});

	it('leaves out Unsorted, which has its own row', () => {
		rememberFolder('a');
		rememberFolder(UNSORTED_ID);
		expect(recentFolders(withFolders('a'))).toEqual(['a']);
	});

	it('leaves out folders that are gone or in Trash, and lists older ones in their place', () => {
		const lib = withFolders('a', 'b', 'c', 'd');
		for (const id of ['a', 'b', 'c', 'gone', 'd']) rememberFolder(id);
		expect(recentFolders(applyChange(lib, trashFolder(lib, 'd', T)))).toEqual(['c', 'b', 'a']);
	});

	it('leaves out folders that don\'t fit, and lists older ones in their place', () => {
		for (const id of ['a', 'b', 'c', 'd']) rememberFolder(id);
		expect(recentFolders(withFolders('a', 'b', 'c', 'd'), (id) => id !== 'c')).toEqual(['d', 'b', 'a']);
	});

	it('is empty when nothing readable is kept', () => {
		const lib = withFolders('a');
		expect(recentFolders(lib)).toEqual([]);
		for (const bad of ['nonsense', '{}', 'null', '[1, null]']) {
			kept.set('recent-folders', bad);
			expect(recentFolders(lib)).toEqual([]);
		}
	});

	it('does without storage when the browser refuses it', () => {
		const refuse = () => {
			throw new Error('denied');
		};
		vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse });
		expect(() => rememberFolder('a')).not.toThrow();
		expect(recentFolders(withFolders('a'))).toEqual([]);
	});
});
