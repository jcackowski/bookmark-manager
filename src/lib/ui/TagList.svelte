<script lang="ts">
	import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
	import TagIcon from '@lucide/svelte/icons/tag';
	import { liveTags, tagCounts, type Library } from '#lib/core/library.ts';
	import { TAG_SORT_LABELS, TAG_SORTS, tagSortItems, type TagSort } from '#lib/ui/actions.ts';
	import { DeviceFlag } from '#lib/ui/device-flag.svelte.ts';
	import FoldButton from '#lib/ui/FoldButton.svelte';
	import { getMenu } from '#lib/ui/menu.svelte.ts';
	import type { Anchor } from '#lib/ui/place.ts';
	import PlaceEntry from '#lib/ui/PlaceEntry.svelte';
	import Tip from '#lib/ui/Tip.svelte';

	/**
	 * The sidebar's Tags section, under the folders: each tag as a place with how many bookmarks have it, by name or
	 * the most used first (kept on the device, from the Sort button beside the heading, as the folders have). The
	 * chevron after it folds the list away, also per device.
	 */
	let {
		library,
		current,
		menuFor,
		onselect,
		onmenu
	}: {
		library: Library;
		/** The tag being shown, if any. */
		current: string | null;
		/** The tag whose menu is open, if any. */
		menuFor: string | null;
		onselect: (id: string) => void;
		onmenu: (id: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) => void;
	} = $props();

	const menu = getMenu();
	const SORT_KEY = 'tag-list-sort';
	let sort = $state<TagSort>(readSort());
	const folded = new DeviceFlag('tags-folded');

	function readSort(): TagSort {
		try {
			return TAG_SORTS.find((s) => s === localStorage.getItem(SORT_KEY)) ?? 'name';
		} catch {
			return 'name';
		}
	}

	function setSort(next: TagSort) {
		sort = next;
		try {
			localStorage.setItem(SORT_KEY, next);
		} catch {
			// The choice just lasts for this visit.
		}
	}

	function sortMenu(e: MouseEvent & { currentTarget: HTMLButtonElement }) {
		const trigger = e.currentTarget;
		menu.open({ label: 'Sort tags', items: tagSortItems(sort, setSort), at: { kind: 'below', rect: trigger.getBoundingClientRect() }, trigger, keyboard: e.detail === 0 });
	}

	const counts = $derived(tagCounts(library));
	/** By name, or the most used first (by name among equals: liveTags is already by name, and the sort is stable). */
	const tags = $derived.by(() => {
		const byName = liveTags(library);
		return sort === 'name' ? byName : byName.sort((a, b) => (counts.get(b.id) ?? 0) - (counts.get(a.id) ?? 0));
	});
</script>

<section class="tags" aria-labelledby="tags-heading">
	<div class="head">
		<h2 id="tags-heading" class="heading" tabindex="-1">Tags</h2>
		{#if tags.length > 1}
			<Tip text="Sort tags: {TAG_SORT_LABELS[sort]}"
				><button
					type="button"
					class={['icon-button', sort !== 'name' && 'sorted']}
					aria-label="Sort tags: {TAG_SORT_LABELS[sort]}"
					aria-haspopup="menu"
					aria-expanded={menu.current?.label === 'Sort tags'}
					onclick={sortMenu}><ArrowUpDown /></button
				></Tip
			>
		{/if}
		<FoldButton folded={folded.on} what="tags" controls="tags-list" ontoggle={() => folded.toggle()} />
	</div>
	<div class="list" id="tags-list" hidden={folded.on}>
		{#each tags as t (t.id)}
			<PlaceEntry
				icon={TagIcon}
				name={t.name}
				count={counts.get(t.id) ?? 0}
				noun={['bookmark', 'bookmarks']}
				current={current === t.id}
				menuOpen={menuFor === t.id}
				tagId={t.id}
				onclick={() => onselect(t.id)}
				onmenu={(at, trigger, keyboard) => onmenu(t.id, at, trigger, keyboard)}
			/>
		{:else}
			<p class="hint empty">No tags yet. Add one under Tags when you edit a bookmark.</p>
		{/each}
	</div>
</section>

<style>
	.tags {
		margin-top: var(--space-2);
		padding-top: var(--space-2);
		border-top: 1px solid var(--line);
	}
	/* The same as the Folders heading above it. */
	.head {
		display: flex;
		align-items: center;
		min-height: var(--target);
		margin-bottom: var(--space-1);
	}
	.heading {
		margin: 0 auto 0 var(--space-2);
		font-size: var(--step--1);
		font-weight: 600;
		color: var(--text-2);
	}
	/* Tinted while the tags are listed by use, so the order's source is visible. */
	.sorted {
		color: var(--accent);
	}
	.list:not([hidden]) {
		display: flex;
		flex-direction: column;
		gap: 1px;
	}
	.empty {
		margin: 0 var(--space-2);
	}
</style>
