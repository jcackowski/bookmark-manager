<script lang="ts">
	import Tip from '#lib/ui/Tip.svelte';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import GripVertical from '@lucide/svelte/icons/grip-vertical';
	import Square from '@lucide/svelte/icons/square';
	import SquareCheck from '@lucide/svelte/icons/square-check';
	import type { SvelteSet } from 'svelte/reactivity';
	import { bookmarksIn, treeFolders, type Library } from '#lib/core/library.ts';
	import type { FolderRecord } from '#lib/core/types.ts';
	import FolderMark from '#lib/ui/FolderMark.svelte';
	import type { DragPayload, DragState } from '#lib/ui/drag.svelte.ts';
	import { menuTrigger } from '#lib/ui/menu-trigger.ts';
	import type { Anchor } from '#lib/ui/place.ts';
	import type { SelectionState } from '#lib/ui/selection.svelte.ts';

	/**
	 * The folders as a tree (the WAI-ARIA tree pattern): one tab stop, arrow keys to move, Right and Left to open and
	 * close, Home and End. Moving selects the folder (`onselect`); Enter or a click also opens it (`onactivate`), which
	 * the one-pane layout uses to show the folder's bookmarks. A click also opens the folders inside, and a click on the
	 * folder already selected closes or opens them. In the drawer (`drawer`), a click on a closed folder opens the
	 * folders inside and stays; the next click activates it. Each folder's menu (`onmenu`) opens from right-click,
	 * Shift+F10 or the menu key, a long press, or the "…" shown on hover (always shown on touch).
	 *
	 * Folders are chosen for batch actions in `selection` (marked with aria-checked, since aria-selected is the open
	 * folder): Ctrl or Cmd+click, Shift+click for a range, Space, Shift+Up and Down, Ctrl+A for every folder in view,
	 * and Escape to let go. While any are chosen each folder's icon becomes a box to tick, and in select mode (from the
	 * menu's Select, for touch) a tap chooses rather than opens. Unsorted isn't in the tree: it's a fixed place above it.
	 *
	 * Folders drag (`drag`) among their siblings or into another folder: with a mouse from anywhere on the row, on touch
	 * from the grip that takes "…"'s place in select mode. A chosen folder drags every chosen one. Alt+Up and Alt+Down
	 * move a folder by one among its siblings (`onreorder`): the way to reorder without dragging.
	 */
	let {
		library,
		selected,
		expanded,
		drawer,
		searching,
		menuFor,
		moving,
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
		/** The tree is in the drawer, which activating a folder closes. */
		drawer: boolean;
		/** Search results show in place of the selected folder's bookmarks, so a click on it goes back to them. */
		searching: boolean;
		onselect: (id: string) => void;
		/** The folder whose menu is open, if any. */
		menuFor: string | null;
		/** The folder whose Move to… is open beside the tree, if any. */
		moving: string | null;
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
			for (const folder of treeFolders(library, parentId)) {
				const hasChildren = treeFolders(library, folder.id).length > 0;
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
	const choosable = $derived(rows.map((r) => r.folder.id));

	/** Chooses a folder. `fromOpen`: a Ctrl- or Shift-click, which builds on the open folder. */
	function pick(id: string, range: boolean, fromOpen = false) {
		const current = fromOpen && choosable.includes(selected) ? selected : null;
		if (range) selection.extend('folder', choosable, id, current);
		else selection.toggle('folder', id, current);
	}

	/** The folder the last click selected: the second click of a double-click on it doesn't close it again. */
	let justSelected: string | null = null;

	function onRowClick(e: MouseEvent, row: Row) {
		const id = row.folder.id;
		if (selection.mode && selection.kind === 'folder') {
			pick(id, e.shiftKey);
			return;
		}
		if (e.ctrlKey || e.metaKey || e.shiftKey) {
			pick(id, e.shiftKey, true);
			return;
		}
		if (selection.kind === 'folder') selection.clear();
		if (drawer) {
			const opens = row.hasChildren && !expanded.has(id);
			if (opens) expanded.add(id);
			onselect(id);
			if (!opens) onactivate(id);
			return;
		}
		if (id !== selected || searching) {
			justSelected = id;
			if (row.hasChildren) expanded.add(id);
			onselect(id);
			onactivate(id);
			return;
		}
		if (e.detail === 2 && justSelected === id) return;
		justSelected = null;
		if (row.hasChildren) toggle(id);
	}

	/** What dragging a folder moves: every chosen folder when it's one of them, else the folder alone. */
	function payload(f: FolderRecord): DragPayload {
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
			onreorder(id, e.key === 'ArrowUp' ? -1 : 1);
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

	function toggle(id: string) {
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
			aria-checked={picking ? selection.has('folder', row.folder.id) : undefined}
			aria-haspopup="menu"
			aria-keyshortcuts="Shift+F10"
			tabindex={row.folder.id === focusable ? 0 : -1}
			class={{ 'menu-open': row.folder.id === menuFor, moving: row.folder.id === moving, picked: selection.has('folder', row.folder.id), dragged: dragged.has(row.folder.id) }}
			data-drop-kind="folder"
			data-drop-id={row.folder.id}
			style:--depth={row.depth - 1}
			onkeydown={(e) => onkeydown(e, row, i)}
			onclick={(e) => onRowClick(e, row)}
			onmousedown={(e) => {
				// A Shift+click or a double-click would select the row's text.
				if (e.shiftKey || e.detail > 1) e.preventDefault();
			}}
			{@attach menuTrigger((at, keyboard, el) => onmenu(row.folder.id, at, el, keyboard))}
			{@attach drag.source(() => payload(row.folder))}
		>
			{#if picking}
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
				<FolderMark icon={row.folder.icon} open={row.folder.id === selected} />
			{/if}
			<span class="name" title={row.folder.name}>{row.folder.name}</span>
			{#if row.count}
				<span class="count"><span class="visually-hidden">, </span>{row.count}<span class="visually-hidden"> {row.count === 1 ? 'bookmark' : 'bookmarks'}</span></span>
			{/if}
			<!-- A pointer route to the menu; keyboard users open it with Shift+F10 or the menu key on the folder. -->
			<Tip text="More actions (Shift+F10)"><span
				class="more"
				aria-hidden="true"
				data-menu-button
				onclick={(e) => {
					e.stopPropagation();
					const li = e.currentTarget.closest('li')!;
					onmenu(row.folder.id, { kind: 'below', rect: e.currentTarget.getBoundingClientRect() }, li, false);
				}}><Ellipsis /></span
			></Tip>
			<!-- Touch's way to drag, in select mode; a mouse drags the row itself. Keyboard users have Alt+Up and Down. -->
			<span class="grip" aria-hidden="true" data-drag-handle><GripVertical /></span>
		</li>
	{/each}
</ul>

<style>
	/* 1px between rows, so chosen rows side by side read as separate rows. */
	.tree {
		display: flex;
		flex-direction: column;
		gap: 1px;
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--target);
		padding: 0 var(--space-3) 0 calc(var(--space-2) + var(--depth) * var(--icon));
		border-radius: var(--radius);
		cursor: pointer;
		outline-offset: -2px;
	}
	/* A faint line down from each folder around this one, from the middle of its icon, over the 1px between rows. */
	li::before {
		content: '';
		position: absolute;
		top: -1px;
		bottom: 0;
		left: calc(var(--space-2) + var(--icon) / 2);
		width: calc(var(--depth) * var(--icon));
		background: repeating-linear-gradient(to right, var(--line) 0 1px, transparent 1px var(--icon));
		pointer-events: none;
	}
	/* Inside the focus ring, not across it. */
	li:focus-visible::before {
		top: 2px;
		bottom: 2px;
	}
	/* Touch screens keep :hover after a tap, so only a pointer that can hover shades the row. */
	@media (hover: hover) {
		li:hover {
			background: var(--surface-2);
		}
	}
	li[aria-selected='true'],
	li.moving,
	li.picked {
		background: var(--surface-2);
	}
	li.moving {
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
	li :global(.icon) {
		color: var(--text-2);
	}
	li[aria-selected='true'] :global(.icon) {
		color: var(--text);
	}
	/* One line, cut with an ellipsis when it doesn't fit; the full name is the row's accessible name. */
	.name {
		flex: 1;
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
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
