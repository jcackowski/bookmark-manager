<script lang="ts">
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import type { Snippet } from 'svelte';
	import { folderPath, homeOf, type Library } from '#lib/core/library.ts';
	import { shownTitle, shownUrl, type BookmarkRecord } from '#lib/core/types.ts';
	import { menuTrigger } from '#lib/ui/menu-trigger.ts';
	import type { Anchor } from '#lib/ui/place.ts';

	/**
	 * A list of bookmarks. Each title opens its page in a new tab, and a click elsewhere on the row opens it in the edit
	 * panel. Each row's menu (`onmenu`) opens from its "…" button (shown on hover or focus with a mouse, always on
	 * touch), right-click, Shift+F10 or the menu key, or a long press. `showFolder` adds each bookmark's folder, for
	 * search results from every folder.
	 */
	let {
		library,
		bookmarks,
		selected,
		showFolder = false,
		menuFor,
		onedit,
		onmenu,
		empty
	}: {
		library: Library;
		bookmarks: BookmarkRecord[];
		selected: string | null;
		showFolder?: boolean;
		/** The bookmark whose menu is open, if any. */
		menuFor: string | null;
		onedit: (id: string) => void;
		/** Opens a bookmark's menu; focus goes back to `trigger` (the row's "…" button) when it closes. */
		onmenu: (id: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) => void;
		empty: Snippet;
	} = $props();

	const menuButton = (row: HTMLElement) => row.querySelector<HTMLElement>('[data-menu-button]')!;
</script>

{#if bookmarks.length === 0}
	<div class="empty">{@render empty()}</div>
{:else}
	<ul class="list">
		{#each bookmarks as b (b.id)}
			{@const title = shownTitle(b)}
			<!-- The row's click is a shortcut to Edit; the keyboard route is Edit in the row's menu. -->
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
			<li
				class={{ selected: b.id === selected, 'menu-open': b.id === menuFor }}
				onclick={(e) => !(e.target as HTMLElement).closest('a, button') && onedit(b.id)}
				{@attach menuTrigger((at, keyboard, row) => onmenu(b.id, at, menuButton(row), keyboard))}
			>
				<div class="text">
					<a class="title" href={b.url} target="_blank" rel="noopener noreferrer">{title}</a>
					<p class="meta">
						<span class="url">{shownUrl(b.url)}</span>
						{#if showFolder}<span class="folder">in {folderPath(library, homeOf(library, b))}</span>{/if}
					</p>
					{#if b.description}<p class="description">{b.description}</p>{/if}
				</div>
				<button
					type="button"
					class="icon-button more"
					aria-label="Actions for {title}"
					aria-haspopup="menu"
					aria-expanded={b.id === menuFor}
					data-menu-button
					data-bookmark={b.id}
					onclick={(e) => onmenu(b.id, { kind: 'below', rect: e.currentTarget.getBoundingClientRect() }, e.currentTarget, e.detail === 0)}><Ellipsis /></button
				>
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
