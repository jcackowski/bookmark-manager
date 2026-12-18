<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import FolderIcon from '@lucide/svelte/icons/folder';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import GripVertical from '@lucide/svelte/icons/grip-vertical';
	import Inbox from '@lucide/svelte/icons/inbox';
	import Square from '@lucide/svelte/icons/square';
	import SquareCheck from '@lucide/svelte/icons/square-check';
	import type { SvelteSet } from 'svelte/reactivity';
	import { bookmarksIn, childFolders, type Library } from '#lib/core/library.ts';
	import { UNSORTED_ID, type FolderRecord } from '#lib/core/types.ts';
	import type { DragPayload, DragState } from '#lib/ui/drag.svelte.ts';
	import { menuTrigger } from '#lib/ui/menu-trigger.ts';
	import type { Anchor } from '#lib/ui/place.ts';
	import type { SelectionState } from '#lib/ui/selection.svelte.ts';

	/**
	 * The folders as a tree (the WAI-ARIA tree pattern): one tab stop, arrow keys to move, Right and Left to open and
	 * close, Home and End. Moving selects the folder (`onselect`); Enter or a click also opens it (`onactivate`), which
	 * the one-pane layout uses to show the folder's bookmarks. Each folder's menu (`onmenu`) opens from right-click,
	 * Shift+F10 or the menu key, a long press, or the "…" shown on hover (always shown on touch).
	 *
	 * Folders are chosen for batch actions in `selection` (marked with aria-checked, since aria-selected is the open
	 * folder): Ctrl or Cmd+click, Shift+click for a range, Space, Shift+Up and Down, Ctrl+A for every folder in view,
	 * and Escape to let go. While any are chosen each folder's icon becomes a box to tick, and in select mode (from the
	 * menu's Select, for touch) a tap chooses rather than opens. Unsorted can't be chosen: it can't move or go to Trash.
	 *
	 * Folders drag (`drag`) among their siblings or into another folder: with a mouse from anywhere on the row, on touch
	 * from the grip that takes "…"'s place in select mode. A chosen folder drags every chosen one. Alt+Up and Alt+Down
	 * move a folder by one among its siblings (`onreorder`): the way to reorder without dragging.
	 */
	let {
		library,
		selected,
		expanded,
		menuFor,
		selection,
		drag,
		onselect,
		onactivate,
		onmenu,
		onreorder
	}: {
		library: Library;
		selected: string;
		/** The open folders. Owned by the caller, so they stay open while the tree is hidden in the one-pane layout. */
		expanded: SvelteSet<string>;
		onselect: (id: string) => void;
		/** The folder whose menu is open, if any. */
		menuFor: string | null;
		selection: SelectionState;
		drag: DragState;
		/** Moves a folder up (-1) or down (1) one place among its siblings. */
		onreorder: (id: string, delta: -1 | 1) => void;
		onactivate: (id: string) => void;
		/** Opens a folder's menu; focus goes back to `trigger` when it closes. */
		onmenu: (id: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) => void;
	} = $props();
	let tree: HTMLUListElement | undefined = $state();

	interface Row {
		folder: FolderRecord;
		depth: number;
		parentId: string | null;
		hasChildren: boolean;
		count: number;
	}

	/** The folders that can be seen, in order: every top-level folder, and the folders inside open ones. */
	const rows = $derived.by(() => {
		const out: Row[] = [];
		const visit = (parentId: string | null, depth: number) => {
			for (const folder of childFolders(library, parentId)) {
				const hasChildren = childFolders(library, folder.id).length > 0;
				out.push({ folder, depth, parentId, hasChildren, count: bookmarksIn(library, folder.id).length });
				if (hasChildren && expanded.has(folder.id)) visit(folder.id, depth + 1);
			}
		};
		visit(null, 1);
		return out;
	});

	/** The folder that takes the tab stop: the selected one when it can be seen, else the first. */
	const focusable = $derived(rows.some((r) => r.folder.id === selected) ? selected : rows[0]?.folder.id);

	const picking = $derived(selection.active('folder'));
	/** The folders in view that can be chosen, in order: what ranges and Ctrl+A cover. */
	const choosable = $derived(rows.map((r) => r.folder.id).filter((id) => id !== UNSORTED_ID));

	/** Chooses a folder. `fromOpen`: a Ctrl- or Shift-click, which builds on the open folder. */
	function pick(id: string, range: boolean, fromOpen = false) {
		if (id === UNSORTED_ID) return;
		const current = fromOpen && choosable.includes(selected) ? selected : null;
		if (range) selection.extend('folder', choosable, id, current);
		else selection.toggle('folder', id, current);
	}

	function onRowClick(e: MouseEvent, id: string) {
		if (selection.mode && selection.kind === 'folder') {
			pick(id, e.shiftKey);
			return;
		}
		if (e.ctrlKey || e.metaKey || e.shiftKey) {
			pick(id, e.shiftKey, true);
			return;
		}
		if (selection.kind === 'folder') selection.clear();
		onselect(id);
		onactivate(id);
	}

	/** What dragging a folder moves: every chosen folder when it's one of them, else the folder alone. */
	function payload(f: FolderRecord): DragPayload | null {
		if (f.id === UNSORTED_ID) return null;
		if (!selection.has('folder', f.id)) return { kind: 'folder', ids: [f.id], label: f.name };
		const ids = rows.map((r) => r.folder.id).filter((id) => selection.ids.has(id));
		return { kind: 'folder', ids, label: ids.length === 1 ? f.name : `${ids.length} folders` };
	}
	const dragged = $derived(new Set(drag.current?.payload.kind === 'folder' ? drag.current.payload.ids : []));

	function focusRow(id: string) {
		onselect(id);
		queueMicrotask(() => tree?.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus());
	}

	function onkeydown(e: KeyboardEvent, row: Row, index: number) {
		const id = row.folder.id;
		/** The folder at a visible position; undefined past either end. */
		const at = (i: number) => rows[i]?.folder.id;
		let target: string | undefined;
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
			e.preventDefault();
			selection.set('folder', choosable);
			return;
		}
		if (e.altKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
			e.preventDefault();
			if (id !== UNSORTED_ID) onreorder(id, e.key === 'ArrowUp' ? -1 : 1);
			return;
		}
		if (e.shiftKey && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
			e.preventDefault();
			target = at(index + (e.key === 'ArrowDown' ? 1 : -1));
			if (!target) return;
			if (!selection.has('folder', id)) pick(id, false);
			pick(target, true);
			focusRow(target);
			return;
		}
		switch (e.key) {
			case 'ArrowDown':
				target = at(index + 1);
				break;
			case 'ArrowUp':
				target = at(index - 1);
				break;
			case 'Home':
				target = at(0);
				break;
			case 'End':
				target = at(rows.length - 1);
				break;
			case 'ArrowRight':
				if (row.hasChildren && !expanded.has(id)) expanded.add(id);
				else if (row.hasChildren) target = at(index + 1);
				break;
			case 'ArrowLeft':
				if (row.hasChildren && expanded.has(id)) expanded.delete(id);
				else if (row.parentId) target = row.parentId;
				break;
			case 'Enter':
				onactivate(id);
				break;
			case ' ':
				pick(id, false);
				break;
			case 'Escape':
				if (!picking) return;
				selection.clear();
				break;
			default:
				return;
		}
		e.preventDefault();
		if (target) focusRow(target);
	}

	function toggle(e: MouseEvent, id: string) {
		e.stopPropagation();
		if (expanded.has(id)) expanded.delete(id);
		else expanded.add(id);
	}
</script>

<ul class={['tree', picking && 'picking']} role="tree" aria-label="Folders" bind:this={tree}>
	{#each rows as row, i (row.folder.id)}
		<li
			role="treeitem"
			data-id={row.folder.id}
			aria-level={row.depth}
			aria-selected={row.folder.id === selected}
			aria-expanded={row.hasChildren ? expanded.has(row.folder.id) : undefined}
			aria-checked={picking && row.folder.id !== UNSORTED_ID ? selection.has('folder', row.folder.id) : undefined}
			aria-haspopup="menu"
			aria-keyshortcuts="Shift+F10"
			tabindex={row.folder.id === focusable ? 0 : -1}
			class={{ 'menu-open': row.folder.id === menuFor, picked: selection.has('folder', row.folder.id), dragged: dragged.has(row.folder.id) }}
			data-drop-kind="folder"
			data-drop-id={row.folder.id}
			style:--depth={row.depth - 1}
			onkeydown={(e) => onkeydown(e, row, i)}
			onclick={(e) => onRowClick(e, row.folder.id)}
			onmousedown={(e) => e.shiftKey && e.preventDefault()}
			{@attach menuTrigger((at, keyboard, el) => onmenu(row.folder.id, at, el, keyboard))}
			{@attach drag.source(() => payload(row.folder))}
		>
			{#if row.hasChildren}
				<!-- Clicking the arrow opens or closes the folder; keyboard users use Right and Left. -->
				<span class="twisty" aria-hidden="true" onclick={(e) => toggle(e, row.folder.id)}><ChevronRight /></span>
			{:else}
				<span class="twisty" aria-hidden="true"></span>
			{/if}
			{#if row.folder.id === UNSORTED_ID}
				<Inbox class="icon" />
			{:else if picking}
				<!-- The box is a pointer target for choosing; the folder's aria-checked carries the state. -->
				<span
					class="box"
					aria-hidden="true"
					onclick={(e) => {
						e.stopPropagation();
						pick(row.folder.id, e.shiftKey);
					}}>{#if selection.has('folder', row.folder.id)}<SquareCheck class="icon" />{:else}<Square class="icon" />{/if}</span
				>
			{:else}
				<FolderIcon class="icon" />
			{/if}
			<span class="name">{row.folder.name}</span>
			<span class="count"><span class="visually-hidden">, </span>{row.count}<span class="visually-hidden"> {row.count === 1 ? 'bookmark' : 'bookmarks'}</span></span>
			<!-- A pointer route to the menu; keyboard users open it with Shift+F10 or the menu key on the folder. -->
			<span
				class="more"
				aria-hidden="true"
				title="More actions (Shift+F10)"
				data-menu-button
				onclick={(e) => {
					e.stopPropagation();
					const li = e.currentTarget.closest('li')!;
					onmenu(row.folder.id, { kind: 'below', rect: e.currentTarget.getBoundingClientRect() }, li, false);
				}}><Ellipsis /></span
			>
			{#if row.folder.id !== UNSORTED_ID}
				<!-- Touch's way to drag, in select mode; a mouse drags the row itself. Keyboard users have Alt+Up and Down. -->
				<span class="grip" aria-hidden="true" data-drag-handle><GripVertical /></span>
			{/if}
		</li>
	{/each}
</ul>

<style>
	.tree {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--target);
		padding: 0 var(--space-3) 0 calc(var(--space-1) + var(--depth) * var(--icon));
		border-radius: var(--radius);
		cursor: pointer;
		outline-offset: -2px;
	}
	/* Touch screens keep :hover after a tap, so only a pointer that can hover shades the row. */
	@media (hover: hover) {
		li:hover {
			background: var(--surface-2);
		}
	}
	li[aria-selected='true'],
	li.picked {
		background: var(--surface-2);
	}
	li[aria-selected='true'] {
		box-shadow: inset 3px 0 0 var(--accent);
	}
	.box {
		display: inline-grid;
		place-items: center;
		flex: none;
	}
	li.picked :global(.icon) {
		color: var(--accent);
	}
	li.dragged {
		opacity: 0.5;
	}
	.grip {
		display: none;
		place-items: center;
		width: var(--target);
		height: var(--target);
		margin-right: calc(-1 * var(--space-3));
		flex: none;
		color: var(--text-2);
		touch-action: none;
	}
	/* On touch while choosing, the grip takes the place of "…" (a long press still opens the menu). */
	@media not ((hover: hover) and (pointer: fine)) {
		.picking .grip {
			display: inline-grid;
		}
		.picking li:has(.grip) .more {
			display: none;
		}
	}
	.twisty {
		display: inline-grid;
		place-items: center;
		width: var(--icon);
		height: var(--target);
		margin-right: calc(-1 * var(--space-1));
		flex: none;
		color: var(--text-2);
	}
	.twisty :global(svg) {
		width: 1rem;
		height: 1rem;
		transition: transform 120ms var(--ease-out);
	}
	li[aria-expanded='true'] > .twisty :global(svg) {
		transform: rotate(90deg);
	}
	li :global(.icon) {
		color: var(--text-2);
	}
	li[aria-selected='true'] :global(.icon) {
		color: var(--text);
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.count {
		color: var(--text-2);
		font-size: var(--step--1);
		font-variant-numeric: tabular-nums;
	}
	.more {
		display: inline-grid;
		place-items: center;
		width: var(--target);
		height: var(--target);
		margin-right: calc(-1 * var(--space-3));
		flex: none;
		border-radius: var(--radius);
		color: var(--text-2);
	}
	.more:hover {
		color: var(--text);
	}
	/* With a mouse, "…" takes the count's place while the folder is hovered, focused or has its menu open. */
	@media (hover: hover) and (pointer: fine) {
		.more {
			display: none;
		}
		li:hover .more,
		li:focus-visible .more,
		li.menu-open .more {
			display: inline-grid;
		}
		li:hover .count,
		li:focus-visible .count,
		li.menu-open .count {
			display: none;
		}
	}
	/* On touch, a long press opens the menu: no text selection or link callout. */
	@media (pointer: coarse) {
		li {
			user-select: none;
			-webkit-touch-callout: none;
		}
	}
</style>
