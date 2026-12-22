<script lang="ts">
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import type { Component } from 'svelte';
	import { menuTrigger } from '#lib/ui/menu-trigger.ts';
	import type { Anchor } from '#lib/ui/place.ts';
	import Tip from '#lib/ui/Tip.svelte';

	/**
	 * A fixed place above the folder tree (Unsorted, Trash), or a tag below it (`tagId`): an icon, its name and how many
	 * things it holds (nothing when empty), marked with aria-current while it's open. With `onmenu` it has a menu like a folder's (right-click, long press, Shift+F10
	 * or the menu key, and "…" on hover), and with `dropId` it takes dropped bookmarks as that folder.
	 */
	let {
		icon: Icon,
		name,
		count,
		noun,
		current,
		menuOpen = false,
		dropId,
		tagId,
		onclick,
		onmenu
	}: {
		icon: Component<{ class?: string }>;
		name: string;
		count: number;
		/** What's counted, as [one, several]. */
		noun: [string, string];
		current: boolean;
		menuOpen?: boolean;
		dropId?: string;
		/** The tag it opens. Menus find a tag's entry by `data-tag` and a place's by `data-place`, so names can't clash. */
		tagId?: string;
		onclick: () => void;
		onmenu?: (at: Anchor, trigger: HTMLElement, keyboard: boolean) => void;
	} = $props();
</script>

<button
	type="button"
	class={['place', current && 'current', menuOpen && 'menu-open']}
	aria-current={current ? 'page' : undefined}
	aria-haspopup={onmenu ? 'menu' : undefined}
	aria-keyshortcuts={onmenu ? 'Shift+F10' : undefined}
	data-place={tagId ? undefined : name}
	data-tag={tagId}
	data-drop-kind={dropId ? 'folder' : undefined}
	data-drop-id={dropId}
	{onclick}
	{@attach onmenu && menuTrigger((at, keyboard, el) => onmenu(at, el, keyboard))}
>
	<Icon class="icon" />
	<span class="name" title={name}>{name}</span>
	{#if count}
		<span class="count"><span class="visually-hidden">, </span>{count}<span class="visually-hidden"> {count === 1 ? noun[0] : noun[1]}</span></span>
	{/if}
	{#if onmenu}
		<!-- A pointer route to the menu; keyboard users open it with Shift+F10 or the menu key on the entry. -->
		<Tip text="More actions (Shift+F10)"
			><span
				class="more"
				aria-hidden="true"
				data-menu-button
				onclick={(e) => {
					e.stopPropagation();
					const place = e.currentTarget.closest('button')!;
					onmenu({ kind: 'below', rect: e.currentTarget.getBoundingClientRect() }, place, false);
				}}><Ellipsis /></span
			></Tip
		>
	{/if}
</button>

<style>
	.place {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--target);
		/* Flush with the sync status's dot above. */
		padding: 0 var(--space-3) 0 var(--space-2);
		border: none;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text);
		font: inherit;
		text-align: start;
	}
	.place :global(.icon) {
		color: var(--text-2);
	}
	@media (hover: hover) {
		.place:hover {
			background: var(--surface-2);
		}
	}
	.place.current {
		background: var(--surface-2);
	}
	.place.current :global(.icon) {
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
	/* With a mouse, "…" takes the count's place while the entry is hovered, focused or has its menu open. */
	@media (hover: hover) and (pointer: fine) {
		.more {
			display: none;
		}
		.place:hover .more,
		.place:focus-visible .more,
		.place.menu-open .more {
			display: inline-grid;
		}
		.place:has(.more):hover .count,
		.place:has(.more):focus-visible .count,
		.place.menu-open .count {
			display: none;
		}
	}
	@media (pointer: coarse) {
		.place {
			user-select: none;
			-webkit-touch-callout: none;
		}
	}
</style>
