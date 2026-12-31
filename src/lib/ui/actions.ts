import ArrowDown from '@lucide/svelte/icons/arrow-down';
import ArrowLeft from '@lucide/svelte/icons/arrow-left';
import ArrowRight from '@lucide/svelte/icons/arrow-right';
import ArrowUp from '@lucide/svelte/icons/arrow-up';
import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
import ChevronsDownUp from '@lucide/svelte/icons/chevrons-down-up';
import ChevronsUpDown from '@lucide/svelte/icons/chevrons-up-down';
import Columns3 from '@lucide/svelte/icons/columns-3';
import Copy from '@lucide/svelte/icons/copy';
import Flame from '@lucide/svelte/icons/flame';
import Merge from '@lucide/svelte/icons/merge';
import ExternalLink from '@lucide/svelte/icons/external-link';
import FolderInput from '@lucide/svelte/icons/folder-input';
import FolderPlus from '@lucide/svelte/icons/folder-plus';
import Palette from '@lucide/svelte/icons/palette';
import Pencil from '@lucide/svelte/icons/pencil';
import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
import SquareCheck from '@lucide/svelte/icons/square-check';
import SquarePen from '@lucide/svelte/icons/square-pen';
import Trash2 from '@lucide/svelte/icons/trash-2';
import X from '@lucide/svelte/icons/x';
import { FOLDER_SORTS, SORTS, UNSORTED_ID, type BookmarkRecord, type FolderRecord, type FolderSort, type Sort, type TagRecord } from '#lib/core/types.ts';
import type { MenuEntry } from '#lib/ui/menu.svelte.ts';
import { LIST_SORTS, TAG_SORT_LABELS, TAG_SORTS, type TagSort } from '#lib/ui/device-sort.svelte.ts';
import { COLUMNS, LAYOUTS, type Display, type Layout } from '#lib/ui/display.svelte.ts';
import { fitWidth, type WidthLimits } from '#lib/ui/pane-width.svelte.ts';

/**
 * What can be done to a folder or a bookmark, as menu items. Each kind is defined once here and used by every way of
 * opening its menu; the handlers come from the manager, which owns the dialogs.
 */

export const SORT_LABELS: Record<Sort, string> = {
	manual: 'Manual',
	'date-desc': 'Newest first',
	'date-asc': 'Oldest first',
	'name-asc': 'Name, A to Z',
	'name-desc': 'Name, Z to A'
};

/** The sorts as radio items (all five unless `sorts` names fewer), the current one ticked. */
export function sortItems(current: Sort, set: (sort: Sort) => void, sorts: readonly Sort[] = SORTS): MenuEntry[] {
	return sorts.map((s) => ({ label: SORT_LABELS[s], checked: current === s, run: () => set(s) }));
}

/** The top-level folder sorts as radio items, the current one ticked. */
export function folderSortItems(current: FolderSort, set: (sort: FolderSort) => void): MenuEntry[] {
	return FOLDER_SORTS.map((s) => ({ label: SORT_LABELS[s], checked: current === s, run: () => set(s) }));
}

/**
 * Where an item sits among the items it can be reordered with, for Move up and Move down (the way to reorder
 * without dragging). Null when it can't be reordered here.
 */
export interface Place {
	index: number;
	count: number;
	/** The items lie in columns, where the next one may be beside this one: they move earlier or later, not up or down. */
	across?: boolean;
}

function moveItems(place: Place | null, moveBy: (delta: -1 | 1) => void): MenuEntry[] {
	if (!place || place.count < 2) return [];
	const out: MenuEntry[] = [];
	if (place.index > 0) out.push({ label: place.across ? 'Move earlier' : 'Move up', icon: place.across ? ArrowLeft : ArrowUp, run: () => moveBy(-1) });
	if (place.index < place.count - 1) out.push({ label: place.across ? 'Move later' : 'Move down', icon: place.across ? ArrowRight : ArrowDown, run: () => moveBy(1) });
	return out;
}

export interface FolderHandlers {
	newFolder(parentId: string): void;
	rename(id: string): void;
	changeIcon(id: string): void;
	move(id: string): void;
	sort(id: string, sort: Sort): void;
	moveBy(id: string, delta: -1 | 1): void;
	select(id: string): void;
	trash(id: string): void;
	/** Shows or hides the folders inside it. */
	toggle(id: string): void;
}

function newFolderInside(f: FolderRecord, h: Pick<FolderHandlers, 'newFolder'>): MenuEntry {
	return { label: 'New folder inside…', icon: FolderPlus, run: () => h.newFolder(f.id) };
}

/**
 * A folder's menu. `place` is where it sits among its sibling folders, and `open` whether the folders inside it show
 * (null when it has none).
 */
export function folderActions(f: FolderRecord, place: Place | null, open: boolean | null, h: FolderHandlers): MenuEntry[] {
	const sort: MenuEntry = { label: 'Sort', icon: ArrowUpDown, items: sortItems(f.sort, (s) => h.sort(f.id, s)) };
	// Unsorted is a fixed place: it holds bookmarks only, keeps its name and stays put, since new bookmarks go there.
	if (f.id === UNSORTED_ID) return [sort];
	const toggle: MenuEntry[] = open === null ? [] : [{ label: open ? 'Collapse' : 'Expand', icon: open ? ChevronsDownUp : ChevronsUpDown, run: () => h.toggle(f.id) }];
	return [
		...toggle,
		newFolderInside(f, h),
		{ label: 'Rename…', icon: Pencil, run: () => h.rename(f.id) },
		{ label: 'Change icon…', icon: Palette, run: () => h.changeIcon(f.id) },
		sort,
		...moveItems(place, (d) => h.moveBy(f.id, d)),
		{ label: 'Move to…', icon: FolderInput, run: () => h.move(f.id) },
		{ label: 'Select', icon: SquareCheck, run: () => h.select(f.id) },
		'separator',
		{ label: 'Move to Trash', icon: Trash2, danger: true, run: () => h.trash(f.id) }
	];
}

/**
 * A folder's menu in the edit pane's folder picker, which is for choosing where a bookmark goes: only making a folder
 * inside it. Unsorted takes no folders, so it has none.
 */
export function pickerFolderActions(f: FolderRecord, h: Pick<FolderHandlers, 'newFolder'>): MenuEntry[] {
	return f.id === UNSORTED_ID ? [] : [newFolderInside(f, h)];
}

export interface BookmarkHandlers {
	open(b: BookmarkRecord): void;
	copyLink(b: BookmarkRecord): void;
	edit(id: string): void;
	move(id: string): void;
	moveBy(id: string, delta: -1 | 1): void;
	/** Absent where bookmarks can't be chosen for batch actions. */
	select?(id: string): void;
	trash(id: string): void;
}

/** A bookmark's menu. `place` is where it sits in its folder's manual order, or null when it can't be moved there. */
export function bookmarkActions(b: BookmarkRecord, place: Place | null, h: BookmarkHandlers): MenuEntry[] {
	const { select } = h;
	return [
		{ label: 'Open in new tab', icon: ExternalLink, run: () => h.open(b) },
		{ label: 'Copy link', icon: Copy, run: () => h.copyLink(b) },
		{ label: 'Edit', icon: SquarePen, run: () => h.edit(b.id) },
		...moveItems(place, (d) => h.moveBy(b.id, d)),
		{ label: 'Move to…', icon: FolderInput, run: () => h.move(b.id) },
		...(select ? [{ label: 'Select', icon: SquareCheck, run: () => select(b.id) }] : []),
		'separator',
		{ label: 'Move to Trash', icon: Trash2, danger: true, run: () => h.trash(b.id) }
	];
}

/** The tag sorts as radio items, the current one ticked. */
export function tagSortItems(current: TagSort, set: (sort: TagSort) => void): MenuEntry[] {
	return TAG_SORTS.map((s) => ({ label: TAG_SORT_LABELS[s], checked: current === s, run: () => set(s) }));
}

export interface TagHandlers {
	rename(id: string): void;
	merge(id: string): void;
	remove(id: string): void;
}

/** A tag's menu. Merge into… only when there's another tag to merge into; merging and deleting ask first. */
export function tagActions(t: TagRecord, tagCount: number, h: TagHandlers): MenuEntry[] {
	return [
		{ label: 'Rename…', icon: Pencil, run: () => h.rename(t.id) },
		...(tagCount > 1 ? [{ label: 'Merge into…', icon: Merge, run: () => h.merge(t.id) }] : []),
		'separator',
		{ label: 'Delete tag…', icon: Trash2, danger: true, run: () => h.remove(t.id) }
	];
}

export const LAYOUT_LABELS: Record<Layout, string> = { list: 'List', compact: 'Compact', grid: 'Grid', masonry: 'Masonry' };

/**
 * The Display menu: how bookmarks are listed. It stays open as options are set. Compact has no room for notes or
 * tags, so they can't be set there; what they're set to still shows, and holds for the other layouts. Only Grid and
 * Masonry have columns.
 */
export function displayItems(d: Display, set: (change: Partial<Display>) => void): MenuEntry[] {
	const compact = d.layout === 'compact';
	return [
		{ group: 'Layout', items: LAYOUTS.map((l) => ({ label: LAYOUT_LABELS[l], checked: d.layout === l, keepOpen: true, run: () => set({ layout: l }) })) },
		'separator',
		{
			group: 'Show',
			items: [
				{ label: 'Notes', checked: d.notes, toggle: true, keepOpen: true, disabled: compact, run: () => set({ notes: !d.notes }) },
				{ label: 'Tags', checked: d.tags, toggle: true, keepOpen: true, disabled: compact, run: () => set({ tags: !d.tags }) }
			]
		},
		...(d.layout === 'grid' || d.layout === 'masonry'
			? ['separator' as const, { label: 'Columns', icon: Columns3, items: COLUMNS.map((n) => ({ label: String(n), checked: d.columns === n, keepOpen: true, run: () => set({ columns: n }) })) }]
			: [])
	];
}

/**
 * Set widths for a resizable pane: the way to resize it with a single click or tap, without dragging. `max` is the
 * widest it can be in this window.
 */
export function widthActions(current: number, limits: WidthLimits, max: number, set: (width: number) => void): MenuEntry[] {
	const choices: [string, number][] = [
		['Narrow', limits.min],
		['Default', limits.default],
		['Wide', max]
	];
	return choices.map(([label, w]) => ({ label, checked: current === fitWidth(w, limits.min, max), run: () => set(w) }));
}

export interface BatchHandlers {
	move(): void;
	clear(): void;
	trash(): void;
}

/** The menu for a chosen folder or bookmark when several are chosen: it acts on all of them. */
export function batchActions(count: number, kind: 'folder' | 'bookmark', h: BatchHandlers): MenuEntry[] {
	const noun = `${count} ${kind === 'folder' ? 'folders' : 'bookmarks'}`;
	return [
		{ label: `Move ${noun} to…`, icon: FolderInput, run: h.move },
		{ label: 'Clear selection', icon: X, run: h.clear },
		'separator',
		{ label: `Move ${noun} to Trash`, icon: Trash2, danger: true, run: h.trash }
	];
}

export interface TrashHandlers {
	restore(): void;
	remove(): void;
}

/** The menu for something in Trash. Deleting for good asks first. */
export function trashActions(h: TrashHandlers): MenuEntry[] {
	return [{ label: 'Restore', icon: RotateCcw, run: h.restore }, 'separator', { label: 'Delete for good…', icon: Trash2, danger: true, run: h.remove }];
}

export interface TrashPlaceHandlers {
	sort(sort: Sort): void;
	empty(): void;
}

/** The Trash place's menu: how Trash is listed, and Empty Trash while it holds anything. Emptying asks first. */
export function trashPlaceActions(count: number, sort: Sort, h: TrashPlaceHandlers): MenuEntry[] {
	const entries: MenuEntry[] = [{ label: 'Sort', icon: ArrowUpDown, items: sortItems(sort, h.sort, LIST_SORTS) }];
	if (count) entries.push('separator', { label: 'Empty Trash…', icon: Flame, danger: true, run: h.empty });
	return entries;
}
