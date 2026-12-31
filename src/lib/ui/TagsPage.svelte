<script lang="ts">
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import TagIcon from '@lucide/svelte/icons/tag';
	import { liveTags, tagCounts, tagsMatching, type Library } from '#lib/core/library.ts';
	import { cleanTagName } from '#lib/core/tags.ts';
	import type { TagSort } from '#lib/ui/device-sort.svelte.ts';
	import { menuTrigger } from '#lib/ui/menu-trigger.ts';
	import type { Anchor } from '#lib/ui/place.ts';
	import Tip from '#lib/ui/Tip.svelte';

	/**
	 * The Tags page: every tag with how many bookmarks outside Trash have it, by name or the most used first, and those
	 * on none listed last under "Unused" with Delete unused…. `query` (the toolbar's search box) filters them by name.
	 * Choosing a tag opens its bookmarks; each row's menu (`onmenu`) opens from its "…" button, right-click, Shift+F10
	 * or the menu key, or a long press, as in the bookmark list.
	 */
	let {
		library,
		query,
		sort,
		menuFor,
		merging,
		onselect,
		onmenu,
		ondeleteunused
	}: {
		library: Library;
		query: string;
		sort: TagSort;
		/** The tag whose menu is open, if any. */
		menuFor: string | null;
		/** The tag whose Merge into… is open beside the list, if any. */
		merging: string | null;
		onselect: (id: string) => void;
		onmenu: (id: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) => void;
		/** Asks to delete every unused tag, whatever the search shows. */
		ondeleteunused: () => void;
	} = $props();

	const counts = $derived(tagCounts(library));
	const typed = $derived(cleanTagName(query));
	const anyTags = $derived(liveTags(library).length > 0);
	/** By name, or the most used first (by name among equals: the list is already by name, and the sort is stable). */
	const found = $derived.by(() => {
		const byName = typed ? tagsMatching(library, typed) : liveTags(library);
		return sort === 'name' ? byName : byName.sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));
	});
	const used = $derived(found.filter((t) => counts.get(t.id)));
	const unused = $derived(found.filter((t) => !counts.get(t.id)));

	const menuButton = (row: HTMLElement) => row.querySelector<HTMLElement>('[data-menu-button]')!;
	const noun = (n: number) => (n === 1 ? '1 bookmark' : `${n} bookmarks`);
</script>

{#snippet rows(tags: typeof found)}
	<ul class="list">
		{#each tags as t (t.id)}
			{@const count = counts.get(t.id) ?? 0}
			<li class={{ 'menu-open': t.id === menuFor, merging: t.id === merging }} {@attach menuTrigger((at, keyboard, row) => onmenu(t.id, at, menuButton(row), keyboard))}>
				<button type="button" class="open" data-tag-row={t.id} onclick={() => onselect(t.id)}>
					<TagIcon class="icon" />
					<span class="name">{t.name}</span>
					<span class="count"><span class="visually-hidden">, </span>{count ? noun(count) : 'No bookmarks'}</span>
				</button>
				<Tip text="More actions"><button
					type="button"
					class="icon-button more"
					aria-label="Actions for {t.name}"
					aria-haspopup="menu"
					aria-expanded={t.id === menuFor}
					data-menu-button
					data-tag={t.id}
					onclick={(e) => onmenu(t.id, { kind: 'below', rect: e.currentTarget.getBoundingClientRect() }, e.currentTarget, e.detail === 0)}><Ellipsis /></button
				></Tip>
			</li>
		{/each}
	</ul>
{/snippet}

{#if !anyTags}
	<p class="empty">No tags yet. Use New tag to make one, or add one under Tags when you edit a bookmark.</p>
{:else if found.length === 0}
	<p class="empty">No tags match “{typed}”.</p>
{:else}
	{#if used.length}
		{@render rows(used)}
	{/if}
	{#if unused.length}
		<section class="unused" aria-labelledby="unused-heading">
			<div class="group-head">
				<h3 id="unused-heading" class="group-heading" tabindex="-1">Unused</h3>
				<button type="button" class="delete-unused" onclick={ondeleteunused}>Delete unused…</button>
			</div>
			{@render rows(unused)}
		</section>
	{/if}
{/if}

<style>
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: 0 var(--space-4) 0 0;
		border-bottom: 1px solid var(--line);
	}
	@media (hover: hover) {
		li:hover {
			background: var(--surface-2);
		}
	}
	li.merging {
		background: var(--surface-2);
		box-shadow: inset 3px 0 0 var(--accent);
	}
	/* The whole row but "…" opens the tag. */
	.open {
		flex: 1;
		min-width: 0;
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: calc(var(--target) + var(--space-3));
		padding: var(--space-2) 0 var(--space-2) var(--space-4);
		border: none;
		border-radius: 0;
		background: none;
		color: var(--text);
		font: inherit;
		text-align: start;
	}
	.open:hover {
		background: none;
	}
	.open:focus-visible {
		outline-offset: -2px;
	}
	.open :global(.icon) {
		flex: none;
		color: var(--text-2);
	}
	.name {
		flex: 1;
		min-width: 0;
		font-size: var(--step-1);
		font-weight: 600;
		line-height: 1.35;
		overflow-wrap: anywhere;
	}
	.count {
		flex: none;
		color: var(--text-2);
		font-size: var(--step--1);
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.more {
		flex: none;
		margin-right: calc(-1 * var(--space-2));
	}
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
	@media (pointer: coarse) {
		li {
			user-select: none;
			-webkit-touch-callout: none;
		}
	}
	/* "Unused" as a quiet heading with its action at the end, like the sidebar's section headings. */
	.group-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		padding: var(--space-4) var(--space-4) var(--space-1);
		border-bottom: 1px solid var(--line);
	}
	.group-heading {
		margin: 0;
		font-size: var(--step--1);
		font-weight: 600;
		color: var(--text-2);
	}
	.delete-unused {
		font-size: var(--step--1);
	}
	.empty {
		margin: 0;
		padding: var(--space-6) var(--space-4);
		color: var(--text-2);
	}
	/* A narrow pane brings the sides in, as the toolbar does, so the rows line up with the search box. */
	@container list-pane (max-width: 679px) {
		li {
			padding-right: var(--space-3);
		}
		.open {
			padding-left: var(--space-3);
		}
		.group-head,
		.empty {
			padding-inline: var(--space-3);
		}
	}
</style>
