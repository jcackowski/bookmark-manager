import { describe, expect, it, vi } from 'vitest';
import { FORMAT, UNSORTED_ID, type BookmarkRecord, type FolderRecord, type TagRecord } from '#lib/core/types.ts';
import { batchActions, bookmarkActions, displayItems, folderActions, pickerFolderActions, tagActions, tagSortItems, trashPlaceActions, widthActions, type FolderHandlers } from '#lib/ui/actions.ts';
import { DISPLAY_DEFAULT, type Layout } from '#lib/ui/display.svelte.ts';
import { SIDEBAR, sidebarMax } from '#lib/ui/pane-width.svelte.ts';
import type { MenuEntry, MenuGroup, MenuItem } from '#lib/ui/menu.svelte.ts';

const folder = (id: string): FolderRecord => ({ format: FORMAT, id, name: id, parentId: null, order: 0, sort: 'name-asc', icon: null, updated: '2026-12-01T00:00:00.000Z', trashed: null, deleted: null });
const handlers = (): FolderHandlers => ({ newFolder: vi.fn(), rename: vi.fn(), changeIcon: vi.fn(), move: vi.fn(), sort: vi.fn(), moveBy: vi.fn(), select: vi.fn(), trash: vi.fn(), toggle: vi.fn() });
const labels = (entries: MenuEntry[]) => entries.map((e) => (e === 'separator' ? '—' : 'group' in e ? e.group : e.label));
const item = (entries: MenuEntry[], label: string) => entries.find((e): e is MenuItem => e !== 'separator' && 'label' in e && e.label === label)!;
const group = (entries: MenuEntry[], name: string) => entries.find((e): e is MenuGroup => e !== 'separator' && 'group' in e && e.group === name)!.items;

describe('folderActions', () => {
	it('offers every action on an ordinary folder', () => {
		expect(labels(folderActions(folder('recipes'), null, null, handlers()))).toEqual(['New folder inside…', 'Rename…', 'Change icon…', 'Sort', 'Move to…', 'Select', '—', 'Move to Trash']);
	});

	it('expands or collapses a folder with folders inside', () => {
		const h = handlers();
		expect(labels(folderActions(folder('recipes'), null, false, h))[0]).toBe('Expand');
		item(folderActions(folder('recipes'), null, true, h), 'Collapse').run!();
		expect(h.toggle).toHaveBeenCalledWith('recipes');
	});

	it("offers only Sort on Unsorted: no renaming, moving, folders inside it, or putting it in Trash", () => {
		expect(labels(folderActions(folder(UNSORTED_ID), null, null, handlers()))).toEqual(['Sort']);
	});

	it("checks the folder's sort and sets another", () => {
		const h = handlers();
		const sort = item(folderActions(folder('recipes'), null, null, h), 'Sort').items!;
		expect(sort.filter((e) => e !== 'separator' && 'checked' in e && e.checked).map((e) => (e as MenuItem).label)).toEqual(['Name, A to Z']);
		item(sort, 'Newest first').run!();
		expect(h.sort).toHaveBeenCalledWith('recipes', 'date-desc');
	});
});

describe('displayItems', () => {
	it('ticks what is chosen, sets another choice, and stays open', () => {
		const set = vi.fn();
		const items = displayItems(DISPLAY_DEFAULT, set);
		const layouts = group(items, 'Layout');
		expect(layouts.map((i) => [i.label, i.checked])).toEqual([['List', true], ['Compact', false], ['Grid', false], ['Masonry', false]]);
		expect(group(items, 'Show').map((i) => [i.label, i.checked])).toEqual([['Notes', false], ['Tags', true]]);
		item(layouts, 'Compact').run!();
		expect(set).toHaveBeenLastCalledWith({ layout: 'compact' });
		item(group(items, 'Show'), 'Tags').run!();
		expect(set).toHaveBeenLastCalledWith({ tags: false });
		expect([...layouts, ...group(items, 'Show')].every((i) => i.keepOpen)).toBe(true);
	});

	it('makes Notes and Tags unavailable in Compact, still showing how they are set', () => {
		const show = group(displayItems({ ...DISPLAY_DEFAULT, layout: 'compact', notes: true }, vi.fn()), 'Show');
		expect(show.map((i) => [i.label, i.checked, i.disabled])).toEqual([['Notes', true, true], ['Tags', true, true]]);
		expect(group(displayItems(DISPLAY_DEFAULT, vi.fn()), 'Show').some((i) => i.disabled)).toBe(false);
	});
});

describe('displayItems, for columns', () => {
	it('offers Columns only in Grid and Masonry', () => {
		const set = vi.fn();
		const offered = (layout: Layout) => !!item(displayItems({ ...DISPLAY_DEFAULT, layout }, set), 'Columns');
		expect([offered('list'), offered('compact'), offered('grid'), offered('masonry')]).toEqual([false, false, true, true]);
		const columns = item(displayItems({ ...DISPLAY_DEFAULT, layout: 'grid' }, set), 'Columns').items!;
		expect(labels(columns)).toEqual(['1', '2', '3', '4', '5', '6']);
		expect(columns.filter((e) => e !== 'separator' && 'checked' in e && e.checked)).toHaveLength(1);
		item(columns, '5').run!();
		expect(set).toHaveBeenCalledWith({ columns: 5 });
	});
});

describe('bookmarkActions', () => {
	const b = { id: 'b1' } as BookmarkRecord;
	const h = { open: vi.fn(), copyLink: vi.fn(), edit: vi.fn(), move: vi.fn(), moveBy: vi.fn(), select: vi.fn(), trash: vi.fn() };
	it('moves a row up and down, and a card in columns earlier and later', () => {
		expect(labels(bookmarkActions(b, { index: 1, count: 3 }, h)).filter((l) => /^Move (?!to)/.test(l))).toEqual(['Move up', 'Move down']);
		expect(labels(bookmarkActions(b, { index: 1, count: 3, across: true }, h)).filter((l) => /^Move (?!to)/.test(l))).toEqual(['Move earlier', 'Move later']);
	});
	it('leaves out Select where bookmarks can\'t be chosen', () => {
		expect(labels(bookmarkActions(b, null, h))).toContain('Select');
		expect(labels(bookmarkActions(b, null, { ...h, select: undefined }))).toEqual(['Open in new tab', 'Copy link', 'Edit', 'Move to…', '—', 'Move to Trash']);
	});
});

describe('pickerFolderActions', () => {
	it('offers only New folder inside, and nothing on Unsorted', () => {
		const h = handlers();
		const entries = pickerFolderActions(folder('recipes'), h);
		expect(labels(entries)).toEqual(['New folder inside…']);
		item(entries, 'New folder inside…').run!();
		expect(h.newFolder).toHaveBeenCalledWith('recipes');
		expect(pickerFolderActions(folder(UNSORTED_ID), h)).toEqual([]);
	});
});

describe('Move up and Move down', () => {
	it('offers only the directions there is room for', () => {
		const at = (index: number, count: number) => labels(folderActions(folder('recipes'), { index, count }, null, handlers())).filter((l) => l.startsWith('Move ') && !l.includes('to'));
		expect(at(0, 3)).toEqual(['Move down']);
		expect(at(1, 3)).toEqual(['Move up', 'Move down']);
		expect(at(2, 3)).toEqual(['Move up']);
		expect(at(0, 1)).toEqual([]);
	});

	it('moves the folder by one', () => {
		const h = handlers();
		item(folderActions(folder('recipes'), { index: 1, count: 3 }, null, h), 'Move up').run!();
		expect(h.moveBy).toHaveBeenCalledWith('recipes', -1);
	});
});

describe('widthActions', () => {
	it('offers narrow, default and wide, checking the current width', () => {
		const set = vi.fn();
		const items = widthActions(288, SIDEBAR, sidebarMax(1440), set) as MenuItem[];
		expect(items.map((i) => `${i.label}${i.checked ? '*' : ''}`)).toEqual(['Narrow', 'Default*', 'Wide']);
		items[2]!.run!();
		expect(set).toHaveBeenCalledWith(576);
	});
});

describe('batchActions', () => {
	it('names the count in each item', () => {
		expect(labels(batchActions(3, 'bookmark', { move: vi.fn(), clear: vi.fn(), trash: vi.fn() }))).toEqual(['Move 3 bookmarks to…', 'Clear selection', '—', 'Move 3 bookmarks to Trash']);
	});
});

describe('trashPlaceActions', () => {
	it('offers Sort without Manual, then Empty Trash while Trash holds anything', () => {
		const h = { sort: vi.fn(), empty: vi.fn() };
		const entries = trashPlaceActions(3, 'name-asc', h);
		expect(labels(entries)).toEqual(['Sort', '—', 'Empty Trash…']);
		const sort = item(entries, 'Sort').items!;
		expect(labels(sort)).toEqual(['Newest first', 'Oldest first', 'Name, A to Z', 'Name, Z to A']);
		expect((item(sort, 'Name, A to Z') as MenuItem).checked).toBe(true);
		item(sort, 'Oldest first').run!();
		expect(h.sort).toHaveBeenCalledWith('date-asc');
		item(entries, 'Empty Trash…').run!();
		expect(h.empty).toHaveBeenCalled();
	});

	it('leaves Empty Trash out while Trash is empty', () => {
		expect(labels(trashPlaceActions(0, 'date-desc', { sort: vi.fn(), empty: vi.fn() }))).toEqual(['Sort']);
	});
});

describe('tagActions', () => {
	const tag: TagRecord = { format: FORMAT, id: 't-1', name: 'Recipes', updated: '2026-12-01T00:00:00.000Z', deleted: null };

	it('renames, merges into another tag, or deletes after asking', () => {
		const h = { rename: vi.fn(), merge: vi.fn(), remove: vi.fn() };
		const entries = tagActions(tag, 2, h);
		expect(labels(entries)).toEqual(['Rename…', 'Merge into…', '—', 'Delete tag…']);
		item(entries, 'Merge into…').run!();
		expect(h.merge).toHaveBeenCalledWith('t-1');
		item(entries, 'Delete tag…').run!();
		expect(h.remove).toHaveBeenCalledWith('t-1');
		expect(item(entries, 'Delete tag…').danger).toBe(true);
	});

	it('leaves out Merge into… when it is the only tag', () => {
		expect(labels(tagActions(tag, 1, { rename: vi.fn(), merge: vi.fn(), remove: vi.fn() }))).toEqual(['Rename…', '—', 'Delete tag…']);
	});
});

describe('tagSortItems', () => {
	it('offers name and most used, the current one ticked', () => {
		const set = vi.fn();
		const entries = tagSortItems('count', set);
		expect(labels(entries)).toEqual(['Name, A to Z', 'Most bookmarks']);
		expect(item(entries, 'Most bookmarks').checked).toBe(true);
		item(entries, 'Name, A to Z').run!();
		expect(set).toHaveBeenCalledWith('name');
	});
});
