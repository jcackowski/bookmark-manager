<script lang="ts">
	import type { Snippet } from 'svelte';
	import { onMount } from 'svelte';
	import { findByUrl, folderOptions, folderPath, homeOf, liveFolder, savePage } from '#lib/core/library.ts';
	import { shownTitle, shownUrl, UNSORTED_ID } from '#lib/core/types.ts';
	import { getPlatform, type Page } from '#lib/platform.ts';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/**
	 * Saves the page in view (the extension's side panel): its title, which can be changed, and a folder, which is
	 * remembered for next time. A page already saved shows where it is instead, with a way to edit it.
	 */
	/** `aside`: controls at the end of the heading row, such as the way to the full manager. */
	let { onedit, aside }: { onedit: (id: string) => void; aside?: Snippet } = $props();

	const FOLDER_KEY = 'quick-save-folder';
	const platform = getPlatform();
	const lib = getLibrary();
	const id = $props.id();

	let page = $state.raw<Page | null>(null);
	let checked = $state(false);
	let title = $state('');
	let chosen = $state(localStorage.getItem(FOLDER_KEY) ?? UNSORTED_ID);
	let error = $state('');

	const folderId = $derived(liveFolder(lib.library, chosen) ? chosen : UNSORTED_ID);
	const options = $derived(folderOptions(lib.library));
	const onWeb = $derived(!!page && /^https?:/i.test(page.url));
	const existing = $derived(page && onWeb ? findByUrl(lib.library, page.url) : undefined);

	async function refresh() {
		const next = (await platform.beside?.currentPage()) ?? null;
		if (next?.url !== page?.url || next?.title !== page?.title) {
			page = next;
			title = next?.title ?? '';
			error = '';
		}
		// A preview image can turn up after the page has loaded; it doesn't touch a title being typed.
		else if (page && next && next.image !== page.image) page = { ...page, image: next.image };
		checked = true;
	}

	onMount(() => {
		void refresh();
		return platform.beside?.watch(() => void refresh());
	});

	async function save(e: SubmitEvent) {
		e.preventDefault();
		if (!page) return;
		error = '';
		const p = page;
		try {
			await lib.apply((l, now, newId) => savePage(l, p, folderId, now, newId(), title).change);
			localStorage.setItem(FOLDER_KEY, folderId);
		} catch (err) {
			error = (err as Error).message;
		}
	}
</script>

<section class="quick" aria-labelledby="{id}-heading">
	<div class="head">
		<h2 id="{id}-heading" class="heading">This page</h2>
		{@render aside?.()}
	</div>
	<div role="status">
		{#if !checked}
			<p class="note">Looking at the page in view…</p>
		{:else if !page || !onWeb}
			<p class="note">Only web pages can be saved: their addresses start with http or https.</p>
		{:else if existing}
			<p class="saved">Saved in {folderPath(lib.library, homeOf(lib.library, existing))} as "{shownTitle(existing)}".</p>
		{/if}
	</div>
	{#if existing}
		<button type="button" onclick={() => onedit(existing.id)}>Edit bookmark</button>
	{:else if page && onWeb}
		<form onsubmit={save} novalidate>
			<div class="field">
				<label for="{id}-title">Title</label>
				<input id="{id}-title" bind:value={title} autocomplete="off" aria-describedby="{id}-url" />
				<p id="{id}-url" class="hint url">{shownUrl(page.url)}</p>
			</div>
			<div class="field">
				<label for="{id}-folder">Folder</label>
				<select id="{id}-folder" value={folderId} onchange={(e) => (chosen = e.currentTarget.value)}>
					{#each options as o (o.id)}
						<option value={o.id}>{o.label}</option>
					{/each}
				</select>
			</div>
			{#if error}<p class="error" role="alert">{error}</p>{/if}
			<button type="submit" class="primary">Save page</button>
		</form>
	{/if}
</section>

<style>
	.quick {
		padding: var(--space-4);
		border-bottom: 1px solid var(--line);
		background: var(--surface);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-3);
		margin: calc(-1 * var(--space-2)) 0 var(--space-2);
	}
	.heading {
		font-size: var(--step--1);
		font-weight: 600;
		color: var(--text-2);
		margin: 0;
	}
	.note {
		margin: 0;
		color: var(--text-2);
	}
	.saved {
		margin: 0 0 var(--space-3);
		overflow-wrap: anywhere;
	}
	.url {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.field:last-of-type {
		margin-bottom: var(--space-3);
	}
</style>
