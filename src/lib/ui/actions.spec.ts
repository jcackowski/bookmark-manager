import { describe, expect, it, vi } from 'vitest';
import { FORMAT, UNSORTED_ID, type FolderRecord } from '#lib/core/types.ts';
import { batchActions, folderActions, widthActions, type FolderHandlers } from '#lib/ui/actions.ts';
import type { MenuEntry, MenuItem } from '#lib/ui/menu.svelte.ts';

const folder = (id: string): FolderRecord => ({ format: FORMAT, id, name: id, parentId: null, order: 0, sort: 'name-asc', updated: '2026-12-01T00:00:00.000Z', trashed: null, deleted: null });
const handlers = (): FolderHandlers => ({ newFolder: vi.fn(), rename: vi.fn(), move: vi.fn(), sort: vi.fn(), select: vi.fn(), trash: vi.fn() });
const labels = (entries: MenuEntry[]) => entries.map((e) => (e === 'separator' ? '—' : e.label));
const item = (entries: MenuEntry[], label: string) => entries.find((e): e is MenuItem => e !== 'separator' && e.label === label)!;

describe('folderActions', () => {
	it('offers every action on an ordinary folder', () => {
		expect(labels(folderActions(folder('recipes'), handlers()))).toEqual(['New folder inside…', 'Rename…', 'Sort', 'Move to…', 'Select', '—', 'Move to Trash']);
	});

	it("doesn't offer moving Unsorted or putting it in Trash", () => {
		expect(labels(folderActions(folder(UNSORTED_ID), handlers()))).toEqual(['New folder inside…', 'Rename…', 'Sort']);
	});

	it("checks the folder's sort and sets another", () => {
		const h = handlers();
		const sort = item(folderActions(folder('recipes'), h), 'Sort').items!;
		expect(sort.filter((e) => e !== 'separator' && e.checked).map((e) => (e as MenuItem).label)).toEqual(['Name, A to Z']);
		item(sort, 'Newest first').run!();
		expect(h.sort).toHaveBeenCalledWith('recipes', 'date-desc');
	});
});

describe('widthActions', () => {
	it('offers narrow, default and wide, checking the current width', () => {
		const set = vi.fn();
		const items = widthActions(288, 1440, set) as MenuItem[];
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
