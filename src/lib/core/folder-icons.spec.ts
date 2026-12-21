import { describe, expect, it } from 'vitest';
import { findColors, findIcons, FOLDER_COLORS, iconColor, iconUrl, matchesName, pickedIcons, sameIcon, tiles, type IconFamily } from '#lib/core/folder-icons.ts';
import { applyChange, emptyLibrary, addFolder, ensureUnsorted, setFolderIcon } from '#lib/core/library.ts';
import { mergeRecord } from '#lib/core/sync.ts';
import { UNSORTED_ID, type FolderIcon } from '#lib/core/types.ts';

const T1 = '2026-12-01T00:00:00.000Z';
const T2 = '2026-12-02T00:00:00.000Z';
const T3 = '2026-12-03T00:00:00.000Z';
const teal: FolderIcon = { kind: 'color', color: 'teal' };
const rocket: FolderIcon = { kind: 'picture', family: 'emoji', name: 'rocket' };

const family = (id: string, groups: IconFamily['groups']): IconFamily => ({ id, title: id, source: id, by: '', url: '', license: '', sheet: { file: `sheets/${id}.webp`, columns: 3 }, picks: ['scarf', 'gone', 'automobile'], groups });
const families = [
	family('emoji', [
		{ title: 'Travel & Places', icons: [['automobile', 'Automobile', 'car vehicle'], ['rocket', 'Rocket', 'launch space']] },
		{ title: 'Objects', icons: [['scarf', 'Scarf', 'neck'], ['card-index', 'Card index', 'file']] }
	]),
	family('classic', [{ title: '', icons: [['car-list', 'Car list', ''], ['anvil', 'Anvil', 'work']] }])
];

describe('pickedIcons', () => {
	it('lists the picks in their own order, across groups, without names the family lacks', () => {
		expect(pickedIcons(families[0]!).map((i) => i[0])).toEqual(['scarf', 'automobile']);
	});
});

describe('matchesName', () => {
	it('matches the start of a word, whatever its case', () => {
		expect(matchesName('def', 'Default')).toBe(true);
		expect(matchesName('fault', 'Default')).toBe(false);
	});
});

describe('tiles', () => {
	it('places icons in rows, on from one group to the next', () => {
		const t = tiles(families[0]!);
		const at = (position: string) => ({ url: '/folder-icons/sheets/emoji.webp', size: '300% 200%', position });
		expect(t.get('automobile')).toEqual(at('0% 0%'));
		expect(t.get('rocket')).toEqual(at('50% 0%'));
		expect(t.get('scarf')).toEqual(at('100% 0%'));
		expect(t.get('card-index')).toEqual(at('0% 100%'));
	});

	it('handles a family that fills one row or less', () => {
		expect(tiles(families[1]!).get('anvil')).toMatchObject({ size: '300% 100%', position: '50% 0%' });
	});
});
const names = (query: string, limit = 100) => findIcons(families, query, limit).found.map((f) => [f.family.id, ...f.icons.map((i) => i[0])]);

describe('findIcons', () => {
	it('finds icons by the start of a word in their name first, then by keyword or group', () => {
		expect(names('car')).toEqual([['emoji', 'card-index', 'automobile'], ['classic', 'car-list']]);
		expect(names('TRAVEL')).toEqual([['emoji', 'automobile', 'rocket']]);
	});

	it('needs every word typed, in any order', () => {
		expect(names('list car')).toEqual([['classic', 'car-list']]);
		expect(names('car rocket')).toEqual([]);
	});

	it('finds nothing for no match, or nothing typed', () => {
		expect(findIcons(families, 'zebra', 100)).toEqual({ found: [], more: false });
		expect(findIcons(families, '  ', 100)).toEqual({ found: [], more: false });
	});

	it('stops at the limit, across families, and says there were more', () => {
		expect(names('car', 2)).toEqual([['emoji', 'card-index', 'automobile']]);
		expect(findIcons(families, 'car', 2).more).toBe(true);
		expect(findIcons(families, 'car', 3).more).toBe(false);
	});
});

describe('folder colors', () => {
	it('are 23 different ones, found by name', () => {
		expect(new Set(FOLDER_COLORS).size).toBe(23);
		expect(findColors('te')).toEqual(['teal']);
		expect(findColors('')).toEqual([...FOLDER_COLORS]);
	});

	it('fall back to the default for one this version does not have', () => {
		expect(iconColor(teal)).toBe('teal');
		expect(iconColor({ kind: 'color', color: 'octarine' })).toBeNull();
		expect(iconColor(rocket)).toBeNull();
		expect(iconColor(null)).toBeNull();
	});
});

describe('iconUrl and sameIcon', () => {
	it('gives the file of a picture only', () => {
		expect(iconUrl(rocket)).toBe('/folder-icons/emoji/rocket.svg');
		expect(iconUrl(teal)).toBeNull();
	});

	it('tells icons apart by kind and name', () => {
		expect(sameIcon(teal, { ...teal })).toBe(true);
		expect(sameIcon(rocket, { ...rocket })).toBe(true);
		expect(sameIcon(null, null)).toBe(true);
		expect(sameIcon(teal, null)).toBe(false);
		expect(sameIcon(teal, rocket)).toBe(false);
		expect(sameIcon(rocket, { ...rocket, family: 'classic' })).toBe(false);
	});
});

describe('setFolderIcon', () => {
	let lib = applyChange(emptyLibrary(), ensureUnsorted(emptyLibrary()));
	lib = applyChange(lib, addFolder(lib, { name: 'Work', parentId: null }, T1, 'work'));

	it('starts plain, takes an icon, and goes back to plain', () => {
		expect(lib.folders.get('work')?.icon).toBeNull();
		const set = applyChange(lib, setFolderIcon(lib, 'work', rocket, T2));
		expect(set.folders.get('work')).toMatchObject({ icon: rocket, updated: T2 });
		expect(applyChange(set, setFolderIcon(set, 'work', null, T3)).folders.get('work')?.icon).toBeNull();
	});

	it('changes nothing for the icon it has, and refuses Unsorted and a missing folder', () => {
		expect(setFolderIcon(lib, 'work', null, T2).folders).toEqual([]);
		expect(() => setFolderIcon(lib, UNSORTED_ID, teal, T2)).toThrow(/Unsorted/);
		expect(() => setFolderIcon(lib, 'gone', teal, T2)).toThrow(/no longer exists/);
	});

	it('merges as a rename does: the newer copy wins, either way round', () => {
		const older = setFolderIcon(lib, 'work', teal, T2).folders[0]!;
		const newer = setFolderIcon(lib, 'work', rocket, T3).folders[0]!;
		expect(mergeRecord(older, newer).icon).toEqual(rocket);
		expect(mergeRecord(newer, older).icon).toEqual(rocket);
	});
});
