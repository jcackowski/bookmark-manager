import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
import Copy from '@lucide/svelte/icons/copy';
import ExternalLink from '@lucide/svelte/icons/external-link';
import FolderInput from '@lucide/svelte/icons/folder-input';
import FolderPlus from '@lucide/svelte/icons/folder-plus';
import Pencil from '@lucide/svelte/icons/pencil';
import SquareCheck from '@lucide/svelte/icons/square-check';
import SquarePen from '@lucide/svelte/icons/square-pen';
import Trash2 from '@lucide/svelte/icons/trash-2';
import X from '@lucide/svelte/icons/x';
import { SORTS, UNSORTED_ID, type BookmarkRecord, type FolderRecord, type Sort } from '#lib/core/types.ts';
import type { MenuEntry } from '#lib/ui/menu.svelte.ts';
import { fitWidth, maxWidth, SIDEBAR_DEFAULT, SIDEBAR_MIN } from '#lib/ui/sidebar.svelte.ts';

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

export interface FolderHandlers {
	newFolder(parentId: string): void;
	rename(id: string): void;
	move(id: string): void;
	sort(id: string, sort: Sort): void;
	select(id: string): void;
	trash(id: string): void;
}

export function folderActions(f: FolderRecord, h: FolderHandlers): MenuEntry[] {
	const sortItems: MenuEntry[] = SORTS.map((s) => ({ label: SORT_LABELS[s], checked: f.sort === s, run: () => h.sort(f.id, s) }));
	const entries: MenuEntry[] = [
		{ label: 'New folder inside…', icon: FolderPlus, run: () => h.newFolder(f.id) },
		{ label: 'Rename…', icon: Pencil, run: () => h.rename(f.id) },
		{ label: 'Sort', icon: ArrowUpDown, items: sortItems }
	];
	// Unsorted stays put: new bookmarks go there.
	if (f.id !== UNSORTED_ID) {
		entries.push(
			{ label: 'Move to…', icon: FolderInput, run: () => h.move(f.id) },
			{ label: 'Select', icon: SquareCheck, run: () => h.select(f.id) },
			'separator',
			{ label: 'Move to Trash', icon: Trash2, danger: true, run: () => h.trash(f.id) }
		);
	}
	return entries;
}

export interface BookmarkHandlers {
	open(b: BookmarkRecord): void;
	copyLink(b: BookmarkRecord): void;
	edit(id: string): void;
	move(id: string): void;
	select(id: string): void;
	trash(id: string): void;
}

export function bookmarkActions(b: BookmarkRecord, h: BookmarkHandlers): MenuEntry[] {
	return [
		{ label: 'Open in new tab', icon: ExternalLink, run: () => h.open(b) },
		{ label: 'Copy link', icon: Copy, run: () => h.copyLink(b) },
		{ label: 'Edit', icon: SquarePen, run: () => h.edit(b.id) },
		{ label: 'Move to…', icon: FolderInput, run: () => h.move(b.id) },
		{ label: 'Select', icon: SquareCheck, run: () => h.select(b.id) },
		'separator',
		{ label: 'Move to Trash', icon: Trash2, danger: true, run: () => h.trash(b.id) }
	];
}

/** Set widths for the folder sidebar: the way to resize it with a single click or tap, without dragging. */
export function widthActions(current: number, windowWidth: number, set: (width: number) => void): MenuEntry[] {
	const choices: [string, number][] = [
		['Narrow', SIDEBAR_MIN],
		['Default', SIDEBAR_DEFAULT],
		['Wide', maxWidth(windowWidth)]
	];
	return choices.map(([label, w]) => ({ label, checked: current === fitWidth(w, windowWidth), run: () => set(w) }));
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
