<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { FolderGroup } from '#lib/core/library.ts';
	import FolderMark from '#lib/ui/FolderMark.svelte';

	/**
	 * The folders inside the open one, below its own bookmarks: each with its icon and name, which open it, how many
	 * bookmarks are directly in it, and the first of them (`list`). "Show all" opens a folder with more than that.
	 * Bookmarks dropped anywhere on a group go into its folder.
	 */
	let { groups, onopen, list }: { groups: FolderGroup[]; onopen: (id: string) => void; list: Snippet<[FolderGroup]> } = $props();
</script>

{#each groups as g (g.folder.id)}
	<section class="group" aria-labelledby="group-{g.folder.id}" data-drop-kind="folder" data-drop-only="bookmark" data-drop-id={g.folder.id}>
		<div class="head">
			<h3 id="group-{g.folder.id}">
				<button type="button" class="open" title={g.folder.name} onclick={() => onopen(g.folder.id)}
					><FolderMark icon={g.folder.icon} /><span class="name">{g.folder.name}</span></button
				>
			</h3>
			<p class="count">{g.count} {g.count === 1 ? 'bookmark' : 'bookmarks'}</p>
		</div>
		{@render list(g)}
		{#if g.count > g.bookmarks.length}
			<button type="button" class="all" data-show-all={g.folder.id} onclick={() => onopen(g.folder.id)}
				>Show all {g.count} <span class="visually-hidden">in {g.folder.name}</span></button
			>
		{/if}
	</section>
{/each}

<style>
	/* It keeps its height in the pane's column. */
	.group {
		flex: none;
		padding-top: var(--space-6);
	}
	.head {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: 0 var(--space-4) var(--space-1);
		border-bottom: 1px solid var(--line);
	}
	h3 {
		min-width: 0;
		margin: 0 0 0 calc(-1 * var(--space-2) - 1px);
		font: inherit;
	}
	/* Quiet buttons whose words, not their edges, line up with the rows. */
	.open,
	.all {
		border-color: transparent;
		background: transparent;
		padding-inline: var(--space-2);
	}
	.open {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		max-width: 100%;
		font-family: var(--font-read);
		font-size: var(--step-1);
		font-weight: 600;
	}
	.open :global(.icon) {
		flex: none;
	}
	.name {
		min-width: 0;
		line-height: 1.4;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.count {
		flex: none;
		margin: 0;
		color: var(--text-2);
		font-size: var(--step--1);
	}
	.all {
		margin: var(--space-1) 0 0 calc(var(--space-2) - 1px);
		color: var(--text-2);
		font-size: var(--step--1);
	}
	@media (hover: hover) {
		.open:hover,
		.all:hover {
			background: var(--surface-2);
			color: var(--text);
		}
	}
	@container list-pane (max-width: 679px) {
		.head {
			padding-inline: var(--space-3);
		}
		.all {
			margin-left: calc(var(--space-1) - 1px);
		}
	}
</style>
