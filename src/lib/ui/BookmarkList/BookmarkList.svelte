<script lang="ts">
	import { untrack } from 'svelte';
	import Tip from '#lib/ui/Tip.svelte';
	import CornerDownLeft from '@lucide/svelte/icons/corner-down-left';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import GripVertical from '@lucide/svelte/icons/grip-vertical';
	import SquarePen from '@lucide/svelte/icons/square-pen';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';
	import { folderPath, homeOf, tagsOf, type Library } from '#lib/core/library.ts';
	import { shortDate } from '#lib/core/time.ts';
	import { clippedUrl, shownHost, shownTitle, type BookmarkRecord } from '#lib/core/types.ts';
	import { columnsFor, type Display } from '#lib/ui/display.svelte.ts';
	import type { DragPayload, DragState } from '#lib/ui/drag.svelte.ts';
	import { menuTrigger } from '#lib/ui/menu-trigger.ts';
	import type { Anchor } from '#lib/ui/place.ts';
	import type { SelectionState } from '#lib/ui/selection.svelte.ts';
	import { placeCards, type Placement } from './masonry.ts';
	import Thumbnail from './Thumbnail.svelte';

	/**
	 * A list of bookmarks. Each title opens its page in a new tab, a tag on a row opens that tag's bookmarks (`ontag`),
	 * and a click elsewhere on the row opens it in the edit panel. Each row's menu (`onmenu`) opens from its "…" button
	 * (shown on hover or focus with a mouse, always on touch), right-click, Shift+F10 or the menu key, or a long press. `showFolder` adds each bookmark's folder, for
	 * search results from every folder.
	 *
	 * `display` is how the bookmarks are listed. List has a row for each with its preview image, and its notes and tags
	 * if they're on. Compact has a line for each: the site's icon, title, site and date.
	 * Grid has a card for each, all of one height, with the preview image on top, in as many columns as fit (up to
	 * `display.columns`); they read across, in the list's order.
	 * Masonry has cards as tall as what's in them, with the whole image and title: each goes in the column that ends
	 * highest. A bookmark with no image to show is a short card there, its site's icon beside its title.
	 *
	 * The list is a size container (`bookmarks`), so its layout follows its own width rather than the window's. From
	 * 560px wide, a mouse hovering a row in List also shows Edit (`onedit`) and Move to Trash (`ontrash`) before "…": pointer
	 * shortcuts out of the tab order, since both are in the row's menu.
	 *
	 * Bookmarks are chosen for batch actions in `selection`: with each row's checkbox (shown on hover or focus with a
	 * mouse, and on every row once anything is chosen), Ctrl or Cmd+click, Shift+click for a range, Ctrl+A for all,
	 * and Escape to let go. A range copies the last one toggled, choosing or letting go; while choosing, holding Shift
	 * over a row marks the rows a click would change. In select mode (from the menu's Select, for touch) a tap anywhere
	 * on a row chooses it.
	 *
	 * Rows drag (`drag`) to reorder or onto a folder: with a mouse from anywhere but the row's controls, on touch from
	 * the grip that takes the "…" button's place in select mode. A chosen row drags every chosen row. Alt+Up and
	 * Alt+Down on a row move it by one (`onreorder`): the way to reorder without dragging.
	 *
	 * A long list shows its first rows and adds more as it's scrolled toward the end, starting again when `view`
	 * changes (another folder, tag, search or sort). `show` makes sure given rows are shown, before focus goes to one.
	 *
	 * `simple` is for a list to find a page in, under a search box (the side panel): nothing can be chosen, dragged or
	 * reordered. Up and Down move between the links, and Up from the first, Escape, Backspace or typing goes back to the
	 * search (`onsearch`). `top` is a search's top result, which Enter in the search opens. While the search has
	 * focus (`atSearch`) it's marked just as a row is when its link has focus, so it counts as the first stop: Down from the search goes to the one after it, and Up from
	 * there goes back to the search.
	 *
	 * `after` is what follows the list, such as the lists of the folders inside: it shows once every row does, so
	 * nothing is pushed down as rows are added. `pageOrder` then has the ids of every list on the page, in order, for
	 * ranges and Ctrl+A to cover them all.
	 */
	let {
		library,
		bookmarks,
		pageOrder,
		view,
		display,
		imageShapes,
		selected,
		showFolder = false,
		simple = false,
		top = null,
		atSearch = false,
		menuFor,
		selection,
		drag,
		onedit,
		ontag,
		onmenu,
		onreorder,
		ontrash,
		onsearch,
		empty,
		after
	}: {
		library: Library;
		bookmarks: BookmarkRecord[];
		/** Every bookmark on the page, when there are more lists than this one. */
		pageOrder?: string[];
		/** Names what the list shows; a change shows only the first rows again. */
		view: string;
		display: Display;
		/** Each preview image's width over its height, by address, once it has loaded; 0 when it wouldn't. */
		imageShapes: Map<string, number>;
		selected: string | null;
		showFolder?: boolean;
		simple?: boolean;
		top?: string | null;
		atSearch?: boolean;
		/** The bookmark whose menu is open, if any. */
		menuFor: string | null;
		selection: SelectionState;
		drag: DragState;
		onedit: (id: string) => void;
		/** Opens a tag's bookmarks, from a tag on a row. */
		ontag: (id: string) => void;
		/** Moves a bookmark up (-1) or down (1) one place. */
		onreorder: (id: string, delta: -1 | 1) => void;
		/** Moves a bookmark to Trash, from the row's quick button. */
		ontrash: (id: string) => void;
		/** From a simple list back to the search box, with the key that did it when it edits the search: a character, 'Backspace', or '' for none. */
		onsearch?: (key: string) => void;
		/** Opens a bookmark's menu; focus goes back to `trigger` (the row's "…" button) when it closes. */
		onmenu: (id: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) => void;
		/** Shown when there are no bookmarks and nothing comes `after`. */
		empty?: Snippet;
		after?: Snippet;
	} = $props();

	/** How many rows are added at a time, and how far from the last one shown the next ones are added. */
	const BATCH = 100;
	const AHEAD = 20;
	let limit = $derived.by(() => {
		void view;
		return BATCH;
	});
	/** Bookmarks asked for by `show`, kept shown until the view changes. */
	let wanted = $derived.by((): string[] => {
		void view;
		return [];
	});

	const menuButton = (row: HTMLElement) => row.querySelector<HTMLElement>('[data-menu-button]')!;
	const compact = $derived(display.layout === 'compact');
	const grid = $derived(display.layout === 'grid');
	let width = $state(0);
	const columns = $derived(columnsFor(width, display.columns));

	const masonry = $derived(display.layout === 'masonry');
	/** Each card's height in Masonry, and how many columns there were when it was measured. */
	const heights = new Map<string, { height: number; columns: number }>();
	/** Counts the measurements, so the cards are placed again after each. */
	let measured = $state(0);
	let measurements = 0;

	/** How far down the list has been in view, with this view and number of columns. */
	let seen = { of: '', depth: 0 };

	function sized(card: HTMLElement, height: number) {
		const of = `${columns} ${view}`;
		seen = { of, depth: Math.max(seen.of === of ? seen.depth : 0, innerHeight - card.parentElement!.getBoundingClientRect().top) };
		heights.set(card.dataset.dropId!, { height, columns });
		measured = ++measurements;
	}
	const resized = new ResizeObserver((entries) => {
		for (const e of entries) sized(e.target as HTMLElement, e.borderBoxSize[0]!.blockSize);
	});
	/** Keeps a card's height known. It's measured at once, so a card just added is in place before anything scrolls to it. */
	const measure: Attachment<HTMLElement> = (card) => {
		const id = card.dataset.dropId!;
		untrack(() => sized(card, card.getBoundingClientRect().height));
		resized.observe(card);
		return () => {
			resized.unobserve(card);
			heights.delete(id);
		};
	};
	const picking = $derived(selection.active('bookmark'));
	const order = $derived(pageOrder ?? bookmarks.map((b) => b.id));
	const count = $derived(Math.max(limit, ...wanted.map((id) => order.indexOf(id) + 1)));
	const shown = $derived(count >= bookmarks.length ? bookmarks : bookmarks.slice(0, count));
	/** The last placement made from heights that were all measured with these columns: what later ones keep to. */
	let settled: Placement | null = null;
	const placed = $derived.by(() => {
		void measured;
		if (!masonry) return null;
		const known = shown.map((b) => heights.get(b.id));
		const p = placeCards(shown.map((b, i) => ({ id: b.id, height: known[i]?.height ?? 0 })), columns, settled, seen.depth);
		if (known.every((k) => k?.columns === columns)) settled = p;
		return p;
	});
	/** Whether the next rows are added when row `i` comes into view: one a little before the end, for a steady scroll,
	   and the last, for a jump to the end that skips over the first. */
	const triggers = (i: number) => shown.length < bookmarks.length && (i === Math.max(0, shown.length - AHEAD) || i === shown.length - 1);

	/** Shows these bookmarks' rows (and those before them); await `tick()` before looking for them. */
	export function show(ids: string[]) {
		wanted = [...wanted, ...ids];
	}

	const rowOf = (el: EventTarget | null) => (el as HTMLElement).closest<HTMLElement>('li[data-drop-id]');

	/** Puts focus on a row's link, with the whole row in view. */
	function focusLink(row: Element) {
		row.querySelector<HTMLElement>('a.title')?.focus({ preventScroll: true });
		row.scrollIntoView({ block: 'nearest' });
	}

	let listEl: HTMLUListElement | undefined = $state();

	/** Puts focus on the link Down goes to from the search: the first, or the one after the top result, if there is one. */
	export function focusFromSearch() {
		const first = listEl?.firstElementChild;
		const row = (top && first?.nextElementSibling) || first;
		if (row) focusLink(row);
	}

	/** Keeps a bookmark in view as the edit panel opens or closes beside the list, which can change how many columns fit. */
	export function keepInView(id: string) {
		// The new width is laid out in the first frame, so the card is in its new place by the second.
		requestAnimationFrame(() =>
			requestAnimationFrame(() => document.querySelector(`li[data-drop-id="${CSS.escape(id)}"]`)?.scrollIntoView({ block: 'nearest' }))
		);
	}

	/** Adds the next rows once this row comes into view, within a pane that scrolls or the window. */
	const more: Attachment<HTMLElement> = (row) => {
		const observer = new IntersectionObserver((entries) => {
			if (entries.some((e) => e.isIntersecting)) limit = count + BATCH;
		});
		observer.observe(row);
		return () => observer.disconnect();
	};
	/** The bookmark being edited, when it's in this list: a Ctrl- or Shift-click on a row builds on it. */
	const current = $derived(selected && order.includes(selected) ? selected : null);

	/** Chooses from a click: Shift for the range from the last one toggled. `fromOpen`: a click on the row, not its box. */
	function pick(e: MouseEvent, id: string, fromOpen = false) {
		const from = fromOpen ? current : null;
		if (e.shiftKey) selection.extend('bookmark', order, id, from);
		else selection.toggle('bookmark', id, from);
	}

	/** What a click would change while Shift is held (not while typing) over a row, in this list or another on the page. */
	const preview = $derived(
		picking && selection.shift && selection.hovered && order.includes(selection.hovered) ? selection.preview('bookmark', order, selection.hovered, current) : null
	);

	function onShiftKey(e: KeyboardEvent) {
		if (e.key !== 'Shift') return;
		selection.shift = e.type === 'keydown' && !(e.target as HTMLElement).closest?.('input:not([type="checkbox"]), textarea, [contenteditable]');
	}

	function onPointerMove(e: PointerEvent) {
		if (e.pointerType !== 'mouse') return;
		selection.shift = e.shiftKey;
		selection.hovered = (e.target as HTMLElement).closest<HTMLElement>('li[data-drop-id]')?.dataset.dropId ?? null;
	}

	function onRowClick(e: MouseEvent, id: string) {
		const target = e.target as HTMLElement;
		if (target.closest('button, input, .pick')) return;
		const link = target.closest('a');
		// In select mode a tap on the title chooses the row too, rather than opening the page.
		if (link && !selection.mode) return;
		if (link) e.preventDefault();
		if (simple) onedit(id);
		else if (selection.mode && selection.kind === 'bookmark') selection.toggle('bookmark', id);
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

	function onSimpleKey(e: KeyboardEvent) {
		if (e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			const row = rowOf(e.target);
			const next = e.key === 'ArrowDown' ? row?.nextElementSibling : row?.previousElementSibling;
			const toSearch = e.key === 'ArrowUp' && (!next || (next as HTMLElement).dataset.dropId === top);
			if (toSearch) onsearch?.('');
			else if (next) focusLink(next);
		} else if (e.key === 'Escape') onsearch?.('');
		else if (e.key === 'Backspace') onsearch?.(e.key);
		// Space scrolls or presses a button, and "/" goes to the search from anywhere.
		else if (e.key.length === 1 && e.key !== ' ' && e.key !== '/') onsearch?.(e.key);
		else return;
		e.preventDefault();
	}

	function onListKey(e: KeyboardEvent) {
		if (simple) return onSimpleKey(e);
		if ((e.target as HTMLElement).closest('input:not([type="checkbox"]), textarea')) return;
		const row = rowOf(e.target);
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

<svelte:window onkeydown={onShiftKey} onkeyup={onShiftKey} onblur={() => (selection.shift = false)} />

{#if bookmarks.length === 0 && !after}
	<div class="empty">{@render empty?.()}</div>
{:else if bookmarks.length}
	<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
	<ul
		class={['list', display.layout, (grid || masonry) && 'cards', picking && 'picking', simple && 'simple', { 'with-folder': showFolder, 'with-notes': display.notes, 'with-tags': display.tags }]}
		style:--columns={columns}
		style:--height={placed ? `${placed.height}px` : undefined}
		bind:this={listEl}
		bind:clientWidth={width}
		onkeydown={onListKey}
		onpointermove={onPointerMove}
		onpointerleave={() => (selection.hovered = null)}
	>
		{#each shown as b, i (b.id)}
			{@const title = shownTitle(b)}
			{@const rowTags = display.tags && !compact ? tagsOf(library, b) : []}
			{@const notes = display.notes && !compact ? b.notes.trim() : ''}
			<!-- The row's click is a shortcut to Edit; the keyboard route is Edit in the row's menu. -->
			{@const picked = selection.has('bookmark', b.id)}
			<!-- Shown by its site's icon alone, a line of text tall: always in Compact, and in Masonry without an image. -->
			{@const byIcon = compact || (masonry && (!b.image || imageShapes.get(b.image) === 0))}
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
			<li
				class={{
					selected: b.id === selected,
					picked,
					top: atSearch && b.id === top,
					'by-icon': byIcon,
					'will-choose': preview?.choose && preview.ids.has(b.id),
					'will-let-go': preview && !preview.choose && preview.ids.has(b.id),
					'menu-open': b.id === menuFor,
					dragged: dragged.has(b.id)
				}}
				data-drop-kind="bookmark"
				data-drop-id={b.id}
				style:--column={placed?.column[i]}
				style:--top={placed ? `${placed.top[i]}px` : undefined}
				data-drop-axis={grid && columns > 1 ? 'x' : undefined}
				onclick={(e) => onRowClick(e, b.id)}
				onmousedown={(e) => !simple && e.shiftKey && e.preventDefault()}
				{@attach menuTrigger((at, keyboard, row) => onmenu(b.id, at, menuButton(row), keyboard))}
				{@attach simple ? undefined : drag.source(() => payload(b))}
				{@attach masonry ? measure : undefined}
				{@attach triggers(i) ? more : undefined}
			>
				<!-- The checkbox lies over the thumbnail (in its corner, or in the icon's place where there's only that), so showing it moves
				     nothing. -->
				<div class="lead">
					<span class="thumb-at"><Thumbnail
							url={b.url}
							image={byIcon ? '' : b.image}
							icon={b.icon}
							shape={byIcon ? 'line' : grid ? 'card' : masonry ? 'natural' : 'row'}
							ratio={imageShapes.get(b.image)}
							onshape={(ratio) => imageShapes.set(b.image, ratio)}
						/></span>
					{#if !simple}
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
					{/if}
				</div>
				<div class="text">
					<a class="title" dir="auto" href={b.url} target="_blank" rel="noopener noreferrer" draggable="false">{title}</a>
					<p class="meta">
						<Tip text={clippedUrl(b.url)}><span class="url">{shownHost(b.url)}</span></Tip>
						<time datetime={b.created}>{shortDate(b.created)}</time>
						{#if showFolder && !compact}<span class="folder">in {folderPath(library, homeOf(library, b))}</span>{/if}
					</p>
					{#if notes}<p class="notes" dir="auto">{notes}</p>{/if}
					{#if rowTags.length}
						<ul class="tags" aria-label="Tags">
							{#each rowTags as t (t.id)}
								<!-- A pointer shortcut, out of the tab order: keyboard users open a tag from the Tags page. -->
								<li><button type="button" tabindex="-1" onclick={() => ontag(t.id)}>{t.name}</button></li>
							{/each}
						</ul>
					{/if}
				</div>
				<!-- Pointer shortcuts for two of the menu's items, out of the tab order: the menu is the keyboard route. -->
				{#if display.layout === 'list'}
					<div class="quick">
						<button type="button" class="quick-edit" tabindex="-1" aria-label="Edit {title}" onclick={() => onedit(b.id)}><SquarePen />Edit</button>
						<Tip text="Move to Trash"
							><button type="button" class="quick-trash" tabindex="-1" aria-label="Move {title} to Trash" onclick={() => ontrash(b.id)}
								><Trash2 /></button
							></Tip
						>
					</div>
				{/if}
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
				{#if simple}<span class="enter" aria-hidden="true"><CornerDownLeft /></span>{/if}
				{#if !simple}<span class="grip" aria-hidden="true" data-drag-handle><GripVertical /></span>{/if}
			</li>
		{/each}
	</ul>
{/if}
{#if shown.length === bookmarks.length}{@render after?.()}{/if}

<style>
	/* The rows lay out by the list's own width, so they suit any pane they're in. */
	.list {
		container: bookmarks / inline-size;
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
	/* A narrow list brings the sides in, as the toolbar does, so the rows line up with the search box. */
	@container bookmarks (max-width: 679px) {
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
	li.picked,
	li.top,
	.simple > li:has(:focus-visible) {
		background: var(--surface-2);
	}
	/* The row Enter would open in a simple list: the top result while typing a search, or the one whose link has focus.
	   The ring round the row stands in for the link's own focus ring, and reads apart from a hovered row. */
	.simple > li:is(.top, :has(> .text > .title:focus-visible)) {
		position: relative;
		outline: 2px solid var(--control);
		outline-offset: -2px;
	}
	.simple .title:focus-visible {
		outline: none;
	}
	/* The key that opens it, where "…" shows on hover. */
	.enter {
		position: absolute;
		top: var(--space-3);
		right: var(--space-3);
		display: none;
		place-items: center;
		width: var(--space-6);
		height: var(--space-6);
		border: 1px solid var(--control);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text-2);
	}
	.enter :global(svg) {
		width: 0.875rem;
		height: 0.875rem;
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
	.thumb-at {
		display: flex;
	}
	.lead {
		position: relative;
		flex: none;
		display: flex;
		border-radius: var(--radius);
		outline-offset: 2px;
	}
	/* A chosen bookmark's thumbnail is ringed in the accent: a shape, so it reads apart from the hover shade. */
	.picked .lead {
		outline: 2px solid var(--accent);
	}
	/* The label covers the thumbnail, so all of it takes the click. The box sits on the thumbnail's corner, partly
	   outside it, on a ring of the surface: it reads against any image and leaves the icon or letter in view. */
	.pick {
		position: absolute;
		inset: 0;
		display: grid;
		place-items: start;
		border-radius: var(--radius);
		cursor: pointer;
	}
	.pick input {
		box-shadow: 0 0 0 2px var(--surface);
		border-radius: 2px;
		translate: -25% -25%;
	}
	/* Holding Shift over a row while choosing: a dashed ring on the rows a click would choose, and on the ones it
	   would let go a grey one with their box faded. Only a mouse hovers, so only a mouse sees it. */
	@media (hover: hover) {
		.will-choose .lead {
			outline: 2px dashed var(--accent);
		}
		.will-let-go .lead {
			outline: 2px dashed var(--control);
		}
		.will-let-go .pick input {
			opacity: 0.5;
		}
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
	@media (hover: hover) {
		.title:hover {
			color: var(--accent);
			text-decoration: underline;
		}
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-3);
		margin: 0;
		color: var(--text-2);
		font-size: var(--step--1);
	}
	/* The host on one line; a longer address is in its tooltip, and the whole one in the edit panel and the link. */
	.url {
		max-width: 100%;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	time {
		white-space: nowrap;
	}
	/* The start of the notes, their line breaks run together; the whole of them is in the edit panel. */
	.notes {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		margin: var(--space-1) 0 0;
		color: var(--text-2);
		font-size: var(--step--1);
		overflow-wrap: anywhere;
	}
	/* Quiet outlined chips, so they show on a hovered or chosen row as well as a plain one. */
	.tags {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		list-style: none;
		margin: var(--space-1) 0 0;
		padding: 0;
	}
	/* Undoes the row rules above, which match any li in the list. */
	.tags li {
		display: block;
		max-width: 100%;
		padding: 0;
		border: 0;
		background: none;
	}
	/* At least 24px tall, the WCAG 2.2 AA target size. */
	.tags button {
		display: block;
		max-width: 100%;
		min-height: var(--space-6);
		padding: 0 var(--space-2);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: transparent;
		color: var(--text-2);
		font-size: var(--step--1);
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	@media (hover: hover) {
		.tags button:hover {
			border-color: var(--control);
			background: transparent;
			color: var(--text);
		}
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
	/* Edit and Move to Trash: only in a wide list, with a mouse, shown as "…" is, and not while choosing. */
	.quick {
		display: none;
		flex: none;
		align-items: center;
		gap: var(--space-1);
		margin: calc(-1 * var(--space-1)) calc(-1 * var(--space-2)) 0 0;
	}
	@container bookmarks (min-width: 560px) {
		@media (hover: hover) and (pointer: fine) {
			.quick {
				display: flex;
				opacity: 0;
			}
			li:hover .quick,
			li:focus-within .quick,
			li.menu-open .quick {
				opacity: 1;
			}
			.picking .quick {
				display: none;
			}
		}
	}
	/* On the row Enter would open, the key takes the place of these buttons until the mouse is over it, or until they have
	   focus themselves. */
	@media (hover: hover) and (pointer: fine) {
		.simple > li:is(.top, :has(> .text > .title:focus-visible)):not(:hover) {
			.enter {
				display: grid;
			}
			.more,
			.quick {
				opacity: 0;
			}
		}
	}
	/* Bordered buttons on --surface, so they stand out from the hovered row's --surface-2; the icons inside carry no
	   frame of their own. Move to Trash is a square holding its icon. A hovered button keeps --surface (the default
	   hover would match the row) and darkens its edge and text instead. */
	.quick button {
		background: var(--surface);
		color: var(--text-2);
	}
	.quick-edit {
		gap: var(--space-1);
		padding-inline: var(--space-2);
	}
	.quick-trash {
		width: var(--target);
		padding: 0;
	}
	.quick button:hover {
		border-color: var(--text-2);
		background: var(--surface);
		color: var(--text);
	}
	.quick .quick-trash:hover {
		color: var(--danger);
	}
	/* On touch, a long press opens the menu: no text selection or link callout. */
	@media (pointer: coarse) {
		li {
			user-select: none;
			-webkit-touch-callout: none;
		}
	}

	/* Compact: one line a bookmark, a target tall. The site and date line up down the list, and a narrow list leaves
	   them out. */
	.compact > li {
		align-items: center;
		min-height: var(--target);
		padding-block: 0;
	}
	.compact .text {
		display: flex;
		align-items: center;
		gap: var(--space-4);
	}
	/* Only as wide as its words, so the rest of the line still opens the edit panel; its line is a target tall. */
	.compact .title {
		min-width: var(--space-6);
		overflow: hidden;
		font-size: var(--step-0);
		line-height: var(--target);
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.compact .meta {
		display: none;
		flex: none;
		flex-wrap: nowrap;
		margin-left: auto;
	}
	.compact .url {
		width: 11rem;
	}
	.compact time {
		width: 6rem;
		text-align: end;
		font-variant-numeric: tabular-nums;
	}
	@container bookmarks (min-width: 560px) {
		.compact .meta {
			display: flex;
		}
	}
	.compact .more,
	.compact .grip {
		margin-block: 0;
	}
	/* The checkbox takes the icon's place, as in the folder tree; its label reaches past the icon to a full target. */
	.by-icon .pick {
		inset: calc((var(--space-6) - var(--target)) / 2);
		margin: 0;
		place-items: center;
	}
	.by-icon .pick input {
		box-shadow: none;
		translate: none;
	}
	.by-icon .lead {
		outline-offset: 0;
	}
	.by-icon.picked .lead {
		outline: none;
	}
	.picking .by-icon .thumb-at {
		visibility: hidden;
	}
	@media (hover: hover) and (pointer: fine) {
		.by-icon:hover .thumb-at,
		.by-icon:focus-within .thumb-at {
			visibility: hidden;
		}
	}

	/* Grid and Masonry: a bordered card for each bookmark. The rows meet, with the space between cards (`--around`)
	   inside each one, so a drag is always over a row and the drop line falls midway between two cards. The padding
	   lines the cards up with the toolbar. */
	.cards {
		--around: var(--space-2);
		--inside: var(--space-3);
		padding: var(--space-2);
	}
	@container list-pane (max-width: 679px) {
		.cards {
			--around: var(--space-1);
			--inside: var(--space-2);
		}
	}
	.grid {
		display: grid;
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
		grid-auto-rows: 1fr;
	}
	/* Each card is put where `placeCards` says, so they stay in the list's order for the keyboard and screen readers. */
	.masonry {
		position: relative;
		flex: none;
		height: calc(var(--height) + 2 * var(--space-2));
	}
	.masonry > li {
		--card: calc((100% - 2 * var(--space-2)) / var(--columns));
		position: absolute;
		left: calc(var(--space-2) + var(--column) * var(--card));
		top: calc(var(--space-2) + var(--top));
		width: var(--card);
	}
	.cards > li {
		display: grid;
		grid-template: auto 1fr / minmax(0, 1fr);
		gap: var(--space-2);
		isolation: isolate;
		padding: calc(var(--around) + 1px);
		border-bottom: none;
		background: none;
		box-shadow: none;
	}
	/* The card itself, behind what's in it: it takes the shade a row would. */
	.cards > li::before {
		content: '';
		position: absolute;
		inset: var(--around);
		z-index: -1;
		border: 1px solid var(--line);
		border-radius: var(--radius);
	}
	.grid > li {
		position: relative;
	}
	.cards > :is(.selected, .picked)::before {
		background: var(--surface-2);
	}
	@media (hover: hover) {
		.cards > li:hover::before {
			background: var(--surface-2);
		}
	}
	/* The card being edited has its whole border in the accent. */
	.cards > .selected::before {
		border-color: var(--accent);
	}
	/* A chosen card is ringed whole, as are those a Shift+click would change. */
	.cards .lead {
		outline: none;
	}
	.cards > .picked::before {
		outline: 2px solid var(--accent);
	}
	@media (hover: hover) {
		.cards > .will-choose::before {
			outline: 2px dashed var(--accent);
		}
		.cards > .will-let-go::before {
			outline: 2px dashed var(--control);
		}
	}
	.cards .thumb-at {
		width: 100%;
	}
	/* Room for everything a card can show, whether or not this bookmark has it: every card is the same height, and
	   adding more of them never changes it. Two lines of title, one or two of site, date and folder, two of notes, one
	   row of tags. */
	.cards .text {
		grid-area: 2 / 1;
		margin: 0 var(--inside) var(--inside);
	}
	.grid .text {
		--room: calc(2.7 * var(--step-1) + 1.5 * var(--step--1));
		--folder-room: 0rem;
		--notes-room: 0rem;
		--tags-room: 0rem;
		min-height: calc(var(--room) + var(--folder-room) + var(--notes-room) + var(--tags-room));
	}
	.grid.with-folder .text {
		--folder-room: calc(1.5 * var(--step--1));
	}
	.grid.with-notes .text {
		--notes-room: calc(3 * var(--step--1) + var(--space-1));
	}
	.grid.with-tags .text {
		--tags-room: calc(var(--space-6) + var(--space-1));
	}
	.grid .title {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
	}
	/* Only as wide as its words, so the space after them opens the edit panel, and clear of "…". */
	.cards .title {
		width: fit-content;
		margin-right: var(--target);
	}
	.masonry .title {
		display: block;
	}
	/* The site gives way to the date, and the folder has a line of its own, which has no say in their widths. */
	.cards .meta {
		display: grid;
		grid-template-columns: minmax(0, max-content) 1fr;
	}
	.cards .folder {
		grid-column: 1 / -1;
		contain: inline-size;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	/* One row: tags that don't fit wrap out of sight, so none is cut through. */
	.grid .tags {
		height: var(--space-6);
		overflow: hidden;
	}
	/* In the image's corner, a target in size: the rest of the image opens the edit panel, as the card does. */
	.cards > li:not(.by-icon) .pick {
		inset: 0 auto auto 0;
		place-items: center;
		width: var(--target);
		height: var(--target);
		margin: 0;
	}
	.cards .pick input {
		translate: none;
	}
	/* Beside the title only, so the lines under it have the card's whole width. */
	.cards .more,
	.cards .grip {
		grid-area: 2 / 1;
		place-self: start end;
		margin-right: var(--space-1);
	}
	/* Masonry without an image: the icon beside the title. */
	.masonry > .by-icon {
		grid-template: auto / auto minmax(0, 1fr);
	}
	.masonry .by-icon .thumb-at {
		width: auto;
	}
	.masonry .by-icon :is(.text, .more, .grip) {
		grid-area: 1 / 2;
		margin-top: var(--inside);
	}
	.masonry .by-icon .text {
		margin-left: 0;
	}
	.masonry .by-icon .lead {
		align-self: start;
		margin: var(--inside) 0 0 var(--inside);
	}
	.masonry .by-icon :is(.more, .grip) {
		margin-top: calc(var(--inside) - var(--space-1));
	}
	.empty {
		padding: var(--space-6) var(--space-4);
		color: var(--text-2);
	}
</style>
