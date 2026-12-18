<script lang="ts">
	import Tip from '#lib/ui/Tip.svelte';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import GripVertical from '@lucide/svelte/icons/grip-vertical';
	import type { Snippet } from 'svelte';
	import { folderPath, homeOf, type Library } from '#lib/core/library.ts';
	import { shownTitle, shownUrl, type BookmarkRecord } from '#lib/core/types.ts';
	import type { DragPayload, DragState } from '#lib/ui/drag.svelte.ts';
	import { menuTrigger } from '#lib/ui/menu-trigger.ts';
	import type { Anchor } from '#lib/ui/place.ts';
	import type { SelectionState } from '#lib/ui/selection.svelte.ts';
	import Thumbnail from '#lib/ui/Thumbnail.svelte';

	/**
	 * A list of bookmarks. Each title opens its page in a new tab, and a click elsewhere on the row opens it in the edit
	 * panel. Each row's menu (`onmenu`) opens from its "…" button (shown on hover or focus with a mouse, always on
	 * touch), right-click, Shift+F10 or the menu key, or a long press. `showFolder` adds each bookmark's folder, for
	 * search results from every folder.
	 *
	 * Bookmarks are chosen for batch actions in `selection`: with each row's checkbox (shown on hover or focus with a
	 * mouse, and on every row once anything is chosen), Ctrl or Cmd+click, Shift+click for a range, Ctrl+A for all,
	 * and Escape to let go. In select mode (from the menu's Select, for touch) a tap anywhere on a row chooses it.
	 *
	 * Rows drag (`drag`) to reorder or onto a folder: with a mouse from anywhere but the row's controls, on touch from
	 * the grip that takes the "…" button's place in select mode. A chosen row drags every chosen row. Alt+Up and
	 * Alt+Down on a row move it by one (`onreorder`): the way to reorder without dragging.
	 */
	let {
		library,
		bookmarks,
		selected,
		showFolder = false,
		menuFor,
		selection,
		drag,
		onedit,
		onmenu,
		onreorder,
		empty
	}: {
		library: Library;
		bookmarks: BookmarkRecord[];
		selected: string | null;
		showFolder?: boolean;
		/** The bookmark whose menu is open, if any. */
		menuFor: string | null;
		selection: SelectionState;
		drag: DragState;
		onedit: (id: string) => void;
		/** Moves a bookmark up (-1) or down (1) one place. */
		onreorder: (id: string, delta: -1 | 1) => void;
		/** Opens a bookmark's menu; focus goes back to `trigger` (the row's "…" button) when it closes. */
		onmenu: (id: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) => void;
		empty: Snippet;
	} = $props();

	const menuButton = (row: HTMLElement) => row.querySelector<HTMLElement>('[data-menu-button]')!;
	const picking = $derived(selection.active('bookmark'));
	const order = $derived(bookmarks.map((b) => b.id));

	/** Chooses or lets go of a bookmark: Shift adds the range from the last one chosen. */
	/** Chooses from a click. `fromOpen`: a Ctrl- or Shift-click on a row, which builds on the bookmark being edited. */
	function pick(e: MouseEvent, id: string, fromOpen = false) {
		const current = fromOpen && selected && order.includes(selected) ? selected : null;
		if (e.shiftKey) selection.extend('bookmark', order, id, current);
		else selection.toggle('bookmark', id, current);
	}

	function onRowClick(e: MouseEvent, id: string) {
		const target = e.target as HTMLElement;
		if (target.closest('button, input, .pick')) return;
		const link = target.closest('a');
		// In select mode a tap on the title chooses the row too, rather than opening the page.
		if (link && !selection.mode) return;
		if (link) e.preventDefault();
		if (selection.mode && selection.kind === 'bookmark') selection.toggle('bookmark', id);
		else if (e.shiftKey || e.ctrlKey || e.metaKey) pick(e, id, true);
		else {
			if (selection.kind === 'bookmark') selection.clear();
			onedit(id);
		}
	}

	/** What dragging a row moves: every chosen row when it's one of them, else the row alone. */
	function payload(b: BookmarkRecord): DragPayload {
		if (!selection.has('bookmark', b.id)) return { kind: 'bookmark', ids: [b.id], label: shownTitle(b) };
		const ids = order.filter((id) => selection.ids.has(id));
		return { kind: 'bookmark', ids, label: ids.length === 1 ? shownTitle(b) : `${ids.length} bookmarks` };
	}
	const dragged = $derived(new Set(drag.current?.payload.kind === 'bookmark' ? drag.current.payload.ids : []));

	function onListKey(e: KeyboardEvent) {
		if ((e.target as HTMLElement).closest('input:not([type="checkbox"]), textarea')) return;
		const row = (e.target as HTMLElement).closest<HTMLElement>('li[data-drop-id]');
		if (e.altKey && (e.key === 'ArrowUp' || e.key === 'ArrowDown') && row) {
			e.preventDefault();
			onreorder(row.dataset.dropId!, e.key === 'ArrowUp' ? -1 : 1);
			return;
		}
		if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
			e.preventDefault();
			selection.set('bookmark', order);
		} else if (e.key === 'Escape' && picking) {
			e.preventDefault();
			selection.clear();
		}
	}
</script>

{#if bookmarks.length === 0}
	<div class="empty">{@render empty()}</div>
{:else}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<ul class={['list', picking && 'picking']} onkeydown={onListKey}>
		{#each bookmarks as b (b.id)}
			{@const title = shownTitle(b)}
			<!-- The row's click is a shortcut to Edit; the keyboard route is Edit in the row's menu. -->
			{@const picked = selection.has('bookmark', b.id)}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
			<li
				class={{ selected: b.id === selected, picked, 'menu-open': b.id === menuFor, dragged: dragged.has(b.id) }}
				data-drop-kind="bookmark"
				data-drop-id={b.id}
				onclick={(e) => onRowClick(e, b.id)}
				onmousedown={(e) => e.shiftKey && e.preventDefault()}
				{@attach menuTrigger((at, keyboard, row) => onmenu(b.id, at, menuButton(row), keyboard))}
				{@attach drag.source(() => payload(b))}
			>
				<!-- The checkbox lies over the thumbnail, so showing it moves nothing; its label is the thumbnail's size. -->
				<div class="lead">
					<Thumbnail url={b.url} image={b.image} />
					<label class="pick">
						<input
							type="checkbox"
							aria-label="Select {title}"
							checked={picked}
							onclick={(e) => {
								pick(e, b.id);
								// The box shows the chosen state, which a Shift-click range can differ from.
								e.currentTarget.checked = selection.has('bookmark', b.id);
							}}
						/>
					</label>
				</div>
				<div class="text">
					<a class="title" href={b.url} target="_blank" rel="noopener noreferrer" draggable="false">{title}</a>
					<p class="meta">
						<span class="url">{shownUrl(b.url)}</span>
						{#if showFolder}<span class="folder">in {folderPath(library, homeOf(library, b))}</span>{/if}
					</p>
					{#if b.description}<p class="description">{b.description}</p>{/if}
				</div>
				<Tip text="More actions"><button
					type="button"
					class="icon-button more"
					aria-label="Actions for {title}"
					aria-haspopup="menu"
					aria-expanded={b.id === menuFor}
					data-menu-button
					data-bookmark={b.id}
					onclick={(e) => onmenu(b.id, { kind: 'below', rect: e.currentTarget.getBoundingClientRect() }, e.currentTarget, e.detail === 0)}><Ellipsis /></button
				></Tip>
				<!-- Touch's way to drag, in select mode; a mouse drags the row itself. Keyboard users have Alt+Up and Down. -->
				<span class="grip" aria-hidden="true" data-drag-handle><GripVertical /></span>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		border-bottom: 1px solid var(--line);
		cursor: pointer;
	}
	/* Narrow windows bring the sides in, as the toolbar does, so the rows line up with the search box. */
	@media (max-width: 679px) {
		li {
			padding-inline: var(--space-3);
		}
	}
	/* Touch screens keep :hover after a tap, so only a pointer that can hover shades the row. */
	@media (hover: hover) {
		li:hover {
			background: var(--surface-2);
		}
	}
	li.selected {
		background: var(--surface-2);
		box-shadow: inset 3px 0 0 var(--accent);
	}
	li.picked {
		background: var(--surface-2);
	}
	li.dragged {
		opacity: 0.5;
	}
	.grip {
		display: none;
		place-items: center;
		flex: none;
		width: var(--target);
		height: var(--target);
		margin: calc(-1 * var(--space-2)) calc(-1 * var(--space-2)) 0 0;
		color: var(--text-2);
		touch-action: none;
	}
	/* On touch in select mode the grip takes the place of "…" (a long press still opens the menu). */
	@media not ((hover: hover) and (pointer: fine)) {
		.picking .grip {
			display: inline-grid;
		}
		.picking .more {
			display: none;
		}
	}
	.lead {
		position: relative;
		flex: none;
		display: flex;
	}
	/* Over the thumbnail, on a veil of the row's surface so the box reads against any image. */
	.pick {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: center;
		border-radius: var(--radius);
		background: color-mix(in srgb, var(--surface) 70%, transparent);
		cursor: pointer;
	}
	.picked .pick {
		background: color-mix(in srgb, var(--surface-2) 55%, transparent);
	}
	/* With a mouse, the checkbox shows on hover or focus, and on every row once anything is chosen. */
	@media (hover: hover) and (pointer: fine) {
		.pick {
			opacity: 0;
		}
		li:hover .pick,
		li:focus-within .pick,
		.picking .pick {
			opacity: 1;
		}
	}
	/* On touch, checkboxes show only while choosing: select mode starts from a row's menu. */
	@media not ((hover: hover) and (pointer: fine)) {
		.list:not(.picking) .pick {
			display: none;
		}
	}
	.text {
		flex: 1;
		min-width: 0;
	}
	.title {
		font-family: var(--font-read);
		font-size: var(--step-1);
		font-weight: 500;
		line-height: 1.35;
		color: var(--text);
		text-decoration: none;
		overflow-wrap: anywhere;
	}
	.title:hover {
		color: var(--accent);
		text-decoration: underline;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-3);
		margin: 0;
		color: var(--text-2);
		font-size: var(--step--1);
	}
	/* One line; the full address is in the edit panel and the link itself. */
	.url {
		max-width: 100%;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.description {
		margin: var(--space-1) 0 0;
		font-size: var(--step-0);
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.more {
		margin: calc(-1 * var(--space-1)) calc(-1 * var(--space-2)) 0 0;
	}
	/* With a mouse, "…" shows while the row is hovered, holds focus or has its menu open. It stays in the layout (and
	   the tab order), only unseen. */
	@media (hover: hover) and (pointer: fine) {
		.more {
			opacity: 0;
		}
		li:hover .more,
		li:focus-within .more,
		li.menu-open .more {
			opacity: 1;
		}
	}
	/* On touch, a long press opens the menu: no text selection or link callout. */
	@media (pointer: coarse) {
		li {
			user-select: none;
			-webkit-touch-callout: none;
		}
	}
	.empty {
		padding: var(--space-6) var(--space-4);
		color: var(--text-2);
	}
</style>
