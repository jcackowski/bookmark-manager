<script lang="ts">
	import type { Snippet } from 'svelte';
	import { folderPath, homeOf, type Library } from '#lib/core/library.ts';
	import { shownTitle, shownUrl, type BookmarkRecord } from '#lib/core/types.ts';

	/**
	 * A list of bookmarks. Each title opens its page in a new tab; Edit (or a click elsewhere on the row) chooses it
	 * for the edit panel. `showFolder` adds each bookmark's folder, for search results from every folder.
	 */
	let {
		library,
		bookmarks,
		selected,
		showFolder = false,
		onedit,
		empty
	}: { library: Library; bookmarks: BookmarkRecord[]; selected: string | null; showFolder?: boolean; onedit: (id: string) => void; empty: Snippet } = $props();
</script>

{#if bookmarks.length === 0}
	<div class="empty">{@render empty()}</div>
{:else}
	<ul class="list">
		{#each bookmarks as b (b.id)}
			{@const title = shownTitle(b)}
			<!-- The row's click is a larger target for Edit; the Edit button is the keyboard route. -->
			<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
			<li class={{ selected: b.id === selected }} onclick={(e) => !(e.target as HTMLElement).closest('a, button') && onedit(b.id)}>
				<div class="text">
					<a class="title" href={b.url} target="_blank" rel="noopener noreferrer">{title}</a>
					<p class="meta">
						<span class="url">{shownUrl(b.url)}</span>
						{#if showFolder}<span class="folder">in {folderPath(library, homeOf(library, b))}</span>{/if}
					</p>
					{#if b.description}<p class="description">{b.description}</p>{/if}
				</div>
				<button type="button" class="edit" aria-label="Edit {title}" data-edit={b.id} aria-pressed={b.id === selected} onclick={() => onedit(b.id)}>Edit</button>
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
	li:hover {
		background: var(--surface-2);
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
		font-size: 1.0625rem;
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
		margin: var(--space-1) 0 0;
		color: var(--text-2);
		font-size: 0.875rem;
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
		font-size: 0.9375rem;
		display: -webkit-box;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		-webkit-box-orient: vertical;
		overflow: hidden;
	}
	.edit {
		flex: none;
		min-height: 2.5rem;
		min-width: 2.75rem;
		padding: 0 var(--space-3);
	}
	.empty {
		padding: var(--space-6) var(--space-4);
		color: var(--text-2);
	}
</style>
