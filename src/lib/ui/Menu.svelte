<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import { untrack } from 'svelte';
	import Self from '#lib/ui/Menu.svelte';
	import type { MenuEntry, MenuGroup, MenuItem } from '#lib/ui/menu.svelte.ts';
	import { place, type Anchor } from '#lib/ui/place.ts';

	/**
	 * A menu (the WAI-ARIA menu pattern): Up and Down move through the items and wrap, Home and End, typing a letter
	 * jumps to the next item starting with it, Enter or Space chooses, Right opens a submenu and Left or Escape closes
	 * it. Escape or Tab closes the whole menu and focus goes back to its trigger; a click outside closes it where it is.
	 * It sits in the top layer as a popover, placed so it stays inside the window. An item with `keepOpen` leaves it open,
	 * and `items` may then change under it: it's placed again when its size does.
	 */
	let {
		label,
		items,
		at,
		trigger,
		keyboard,
		focusFirst = true,
		onclose,
		onback
	}: {
		label: string;
		items: MenuEntry[];
		at: Anchor;
		/** What opened the menu: a scroll that leaves it where it was (a button in a sticky toolbar) doesn't close the menu. */
		trigger?: HTMLElement;
		keyboard: boolean;
		/** Puts focus on the first item when the menu opens; a submenu opened by hovering leaves focus where it is. */
		focusFirst?: boolean;
		/** Closes the whole menu, and every submenu; `ring` false after a choice made with a pointer. */
		onclose: (returnFocus: boolean, ring?: boolean) => void;
		/** Set on a submenu: closes just this level, with focus back on the item that opened it. */
		onback?: () => void;
	} = $props();

	let menu: HTMLDivElement | undefined;
	let sub = $state<{ index: number; at: Anchor; keyboard: boolean; focusFirst: boolean } | null>(null);
	let typed = '';
	let typedTimer: ReturnType<typeof setTimeout> | undefined;

	const isGroup = (e: MenuEntry): e is MenuGroup => typeof e === 'object' && 'group' in e;
	/** The entries with each group's items in line, so every item has one index however it's drawn. */
	const flat = $derived(items.flatMap((e): (MenuItem | 'separator')[] => (isGroup(e) ? e.items : [e])));
	/** The index in `flat` of the first item of the entry at `entry`. */
	const startOf = (entry: number) => items.slice(0, entry).reduce((n, e) => n + (isGroup(e) ? e.items.length : 1), 0);

	const itemEls = () => [...(menu?.querySelectorAll<HTMLElement>('[data-index]') ?? [])];
	const itemAt = (index: number) => flat[index] as MenuItem;

	function position(node: HTMLDivElement) {
		const view = { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight };
		const p = place({ width: node.offsetWidth, height: node.offsetHeight }, at, view);
		node.style.left = `${p.left}px`;
		node.style.top = `${p.top}px`;
		node.style.transformOrigin = p.origin;
	}

	function show(node: HTMLDivElement) {
		menu = node;
		node.showPopover();
		untrack(() => {
			position(node);
			if (focusFirst) itemEls()[0]?.focus();
		});
		const resized = new ResizeObserver(() => position(node));
		resized.observe(node);
		return () => resized.disconnect();
	}

	/** The top-level menu closes on a press outside every menu, a scroll that moves its trigger, a resize, or the window losing focus. */
	function dismissals() {
		if (onback) return;
		const outside = (e: Event) => !(e.target instanceof Element && e.target.closest('[role="menu"]'));
		const onpointerdown = (e: PointerEvent) => outside(e) && onclose(false);
		const top = () => trigger?.getBoundingClientRect().top;
		const openedAt = top();
		const onscroll = (e: Event) => outside(e) && (openedAt === undefined || top() !== openedAt) && onclose(false);
		const onleave = () => onclose(false);
		document.addEventListener('pointerdown', onpointerdown, true);
		document.addEventListener('scroll', onscroll, true);
		window.addEventListener('resize', onleave);
		window.addEventListener('blur', onleave);
		return () => {
			document.removeEventListener('pointerdown', onpointerdown, true);
			document.removeEventListener('scroll', onscroll, true);
			window.removeEventListener('resize', onleave);
			window.removeEventListener('blur', onleave);
			clearTimeout(typedTimer);
		};
	}

	function openSub(index: number, how: { keyboard: boolean; focusFirst: boolean }) {
		const el = menu?.querySelector<HTMLElement>(`[data-index="${index}"]`);
		if (!el) return;
		sub = { index, at: { kind: 'beside', rect: el.getBoundingClientRect() }, ...how };
	}

	function closeSub() {
		const index = sub?.index;
		sub = null;
		if (index !== undefined) menu?.querySelector<HTMLElement>(`[data-index="${index}"]`)?.focus();
	}

	function choose(e: MouseEvent, item: MenuItem, index: number) {
		if (item.disabled) return;
		if (item.items) {
			// A click with detail 0 came from Enter or Space.
			openSub(index, { keyboard: e.detail === 0, focusFirst: true });
			return;
		}
		if (item.keepOpen) sub = null;
		else onclose(true, e.detail === 0);
		item.run?.();
	}

	function hover(item: MenuItem, index: number, el: HTMLElement) {
		el.focus({ preventScroll: true });
		if (item.items && !item.disabled) {
			if (sub?.index !== index) openSub(index, { keyboard: false, focusFirst: false });
		} else if (sub) {
			sub = null;
		}
	}

	function onkeydown(e: KeyboardEvent) {
		const els = itemEls();
		const i = els.indexOf(document.activeElement as HTMLElement);
		const go = (n: number) => els[(n + els.length) % els.length]?.focus();
		switch (e.key) {
			case 'ArrowDown':
				go(i + 1);
				break;
			case 'ArrowUp':
				go(i < 0 ? -1 : i - 1);
				break;
			case 'Home':
				go(0);
				break;
			case 'End':
				go(-1);
				break;
			case 'ArrowRight': {
				const index = Number(els[i]?.dataset.index);
				if (i < 0 || !itemAt(index).items || itemAt(index).disabled) return;
				openSub(index, { keyboard: true, focusFirst: true });
				break;
			}
			case 'ArrowLeft':
				if (!onback) return;
				onback();
				break;
			case 'Escape':
				if (onback) onback();
				else onclose(true);
				break;
			case 'Tab':
				onclose(true);
				break;
			default: {
				if (e.key.length !== 1 || e.ctrlKey || e.metaKey || e.altKey) return;
				clearTimeout(typedTimer);
				typed += e.key.toLowerCase();
				typedTimer = setTimeout(() => (typed = ''), 500);
				// A repeated letter cycles through the items that start with it.
				const query = typed.length > 1 && [...typed].every((c) => c === typed[0]) ? typed[0]! : typed;
				const from = query.length === 1 ? i + 1 : Math.max(i, 0);
				const order = [...els.slice(from), ...els.slice(0, from)];
				order.find((el) => el.textContent?.trim().toLowerCase().startsWith(query))?.focus();
			}
		}
		e.preventDefault();
		e.stopPropagation();
	}
</script>

<div class={['menu', !keyboard && 'animate']} role="menu" aria-label={label} tabindex="-1" popover="manual" {onkeydown} {@attach show} {@attach dismissals}>
	{#each items as entry, i (i)}
		{#if entry === 'separator'}
			<div class="separator" role="separator"></div>
		{:else if isGroup(entry)}
			<div role="group" aria-label={entry.group}>
				<div class="heading" aria-hidden="true">{entry.group}</div>
				{#each entry.items as one, j (j)}
					{@render item(one, startOf(i) + j)}
				{/each}
			</div>
		{:else}
			{@render item(entry, startOf(i))}
		{/if}
	{/each}
</div>

{#snippet item(entry: MenuItem, index: number)}
	{@const Icon = entry.icon}
	<button
		type="button"
		role={entry.checked === undefined ? 'menuitem' : entry.toggle ? 'menuitemcheckbox' : 'menuitemradio'}
		aria-checked={entry.checked}
		aria-disabled={entry.disabled}
		aria-haspopup={entry.items ? 'menu' : undefined}
		aria-expanded={entry.items ? sub?.index === index : undefined}
		tabindex="-1"
		data-index={index}
		class={{ danger: entry.danger }}
		onclick={(e) => choose(e, entry, index)}
		onpointerenter={(e) => e.pointerType === 'mouse' && hover(entry, index, e.currentTarget)}
	>
		{#if entry.checked !== undefined}
			<span class="mark">{#if entry.checked}<Check />{/if}</span>
		{:else if Icon}
			<Icon />
		{/if}
		<span class="label">{entry.label}</span>
		{#if entry.items}<ChevronRight class="more" />{/if}
	</button>
{/snippet}

{#if sub}
	{@const parent = itemAt(sub.index)}
	<Self label={parent.label} items={parent.items ?? []} at={sub.at} keyboard={sub.keyboard} focusFirst={sub.focusFirst} {onclose} onback={closeSub} />
{/if}

<style>
	.menu {
		inset: auto;
		margin: 0;
		min-width: 13rem;
		max-width: calc(100vw - 1rem);
		max-height: calc(100dvh - 1rem);
		overflow-y: auto;
		padding: var(--space-1);
		/* The shadow doesn't show on a dark page, so dark gets an edge instead. */
		border: 1px solid light-dark(transparent, var(--line));
		border-radius: var(--radius-float);
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow-float);
	}
	.menu:focus {
		outline: none;
	}
	.animate {
		transition:
			opacity 150ms var(--ease-out),
			scale 150ms var(--ease-out);
		@starting-style {
			opacity: 0;
			scale: 0.97;
		}
	}
	button {
		display: flex;
		width: 100%;
		justify-content: flex-start;
		gap: var(--space-3);
		padding: 0 var(--space-3);
		border: none;
		border-radius: var(--radius);
		background: none;
		text-align: left;
		outline-offset: -2px;
	}
	button:hover,
	button:focus-visible,
	button[aria-expanded='true'] {
		background: var(--surface-2);
	}
	button :global(svg) {
		color: var(--text-2);
	}
	button.danger,
	button.danger :global(svg) {
		color: var(--danger);
	}
	button[aria-disabled='true'] {
		cursor: default;
	}
	button[aria-disabled='true'] > * {
		opacity: 0.4;
	}
	/* Lined up with the items' labels' start, over the marks. */
	.heading {
		padding: var(--space-2) var(--space-3) var(--space-1);
		color: var(--text-2);
		font-size: var(--step--1);
		font-weight: 600;
	}
	.mark {
		display: inline-grid;
		place-items: center;
		width: var(--icon);
		flex: none;
	}
	.label {
		flex: 1;
	}
	.separator {
		height: 1px;
		margin: var(--space-1) 0;
		background: var(--line);
	}
	@media (prefers-reduced-motion: reduce) {
		.animate {
			transition: opacity 150ms var(--ease-out);
			@starting-style {
				scale: 1;
			}
		}
	}
</style>
