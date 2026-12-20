<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import TagIcon from '@lucide/svelte/icons/tag';
	import { bookmarkInTrash, liveTags, type Library } from '#lib/core/library.ts';
	import type { Anchor } from '#lib/ui/place.ts';
	import PlaceEntry from '#lib/ui/PlaceEntry.svelte';

	/**
	 * The sidebar's Tags section, under the folders: each tag as a place with how many bookmarks have it. Its heading
	 * folds the list away; whether it's folded stays on the device.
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

	const FOLDED_KEY = 'tags-folded';
	let folded = $state(readFolded());

	function readFolded(): boolean {
		try {
			return localStorage.getItem(FOLDED_KEY) === '1';
		} catch {
			return false;
		}
	}

	function toggle() {
		folded = !folded;
		try {
			localStorage.setItem(FOLDED_KEY, folded ? '1' : '0');
		} catch {
			// The choice just lasts for this visit.
		}
	}

	const tags = $derived(liveTags(library));
	/** How many bookmarks outside Trash have each tag, counted in one pass. */
	const counts = $derived.by(() => {
		const out = new Map<string, number>();
		for (const b of library.bookmarks.values()) {
			if (b.deleted || bookmarkInTrash(library, b)) continue;
			for (const [id, mark] of Object.entries(b.tags)) if (mark.on) out.set(id, (out.get(id) ?? 0) + 1);
		}
		return out;
	});
</script>

<section class="tags" aria-labelledby="tags-heading">
	<h2 class="heading">
		<button type="button" id="tags-heading" class="toggle" aria-expanded={!folded} aria-controls="tags-list" onclick={toggle}>
			<ChevronRight class={folded ? 'chevron' : 'chevron open'} />Tags
		</button>
	</h2>
	<div id="tags-list" class="list" hidden={folded}>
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
	.heading {
		margin: 0 0 var(--space-1);
		font-size: var(--step--1);
	}
	/* Looks like the Folders heading above it, as a button that folds the list. */
	.toggle {
		justify-content: flex-start;
		gap: var(--space-1);
		width: 100%;
		padding: 0 var(--space-2);
		border: none;
		background: none;
		color: var(--text-2);
		font-weight: 600;
	}
	@media (hover: hover) {
		.toggle:hover {
			background: var(--surface-2);
			color: var(--text);
		}
	}
	/* Smaller than --icon, as the tree's expand arrows are. */
	.toggle :global(.chevron) {
		width: 1rem;
		height: 1rem;
		transition: transform 150ms var(--ease-out);
	}
	.toggle :global(.chevron.open) {
		transform: rotate(90deg);
	}
	.list {
		display: flex;
		flex-direction: column;
		gap: 1px;
	}
	.list[hidden] {
		display: none;
	}
	.empty {
		margin: 0 var(--space-2);
	}
</style>
