<script lang="ts">
	import { deleteBookmark, editBookmark, folderOptions } from '#lib/core/library.ts';
	import type { BookmarkRecord } from '#lib/core/types.ts';
	import ConfirmDialog from '#lib/ui/ConfirmDialog.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/**
	 * Edits one bookmark: your own title, its description, its address and its folder. The fields start from the
	 * bookmark as saved, and start again when it changes (a save here or in another page).
	 */
	let { bookmark, onclose, headingLevel = 2 }: { bookmark: BookmarkRecord; onclose: () => void; headingLevel?: 2 | 3 } = $props();

	const lib = getLibrary();
	const id = $props.id();

	let title = $derived(bookmark.title);
	let description = $derived(bookmark.description);
	let url = $derived(bookmark.url);
	let folder = $derived(bookmark.folderId);
	let error = $state('');
	let saved = $state(false);
	let confirming = $state(false);
	const options = $derived(folderOptions(lib.library));

	async function save(e: SubmitEvent) {
		e.preventDefault();
		error = '';
		saved = false;
		try {
			await lib.apply((l, now) => editBookmark(l, bookmark.id, { title, description, url, folderId: folder }, now));
			saved = true;
		} catch (err) {
			error = (err as Error).message;
		}
	}
</script>

<section class="panel" aria-labelledby="{id}-heading">
	<svelte:element this={`h${headingLevel}`} id="{id}-heading" class="heading">Edit bookmark</svelte:element>
	<form onsubmit={save} oninput={() => (saved = false)} novalidate>
		<div class="field">
			<label for="{id}-title">Your title</label>
			<input id="{id}-title" bind:value={title} autocomplete="off" placeholder={bookmark.pageTitle || undefined} aria-describedby="{id}-title-hint" />
			<p id="{id}-title-hint" class="hint">
				{bookmark.pageTitle ? `Shown instead of the page's title, "${bookmark.pageTitle}". Leave empty to use the page's.` : 'Shown instead of the address. Leave empty to show the address.'}
			</p>
		</div>
		<div class="field">
			<label for="{id}-description">Description</label>
			<textarea id="{id}-description" bind:value={description}></textarea>
		</div>
		<div class="field">
			<label for="{id}-url">Address</label>
			<input id="{id}-url" bind:value={url} type="url" inputmode="url" autocomplete="off" />
		</div>
		<div class="field">
			<label for="{id}-folder">Folder</label>
			<select id="{id}-folder" bind:value={folder}>
				{#each options as o (o.id)}
					<option value={o.id}>{o.label}</option>
				{/each}
			</select>
		</div>
		<p class="status" role="status">
			{#if error}<span class="error">{error}</span>{:else if saved}Saved.{/if}
		</p>
		<div class="actions">
			<button type="submit" class="primary">Save</button>
			<button type="button" onclick={onclose}>Close</button>
			<button type="button" class="danger delete" onclick={() => (confirming = true)}>Delete…</button>
		</div>
	</form>
</section>

{#if confirming}
	<ConfirmDialog
		title="Delete this bookmark?"
		message={`"${bookmark.title || bookmark.pageTitle || bookmark.url}" will be deleted from every device it syncs to.`}
		confirmLabel="Delete bookmark"
		onconfirm={async () => {
			await lib.apply((l, now) => deleteBookmark(l, bookmark.id, now));
			onclose();
		}}
		onclose={() => (confirming = false)}
	/>
{/if}

<style>
	.panel {
		padding: var(--space-4);
	}
	.heading {
		font-family: var(--font-read);
		font-size: var(--step-2);
		font-weight: 600;
		margin: 0 0 var(--space-4);
	}
	.status {
		min-height: 1lh;
		margin: 0 0 var(--space-2);
		color: var(--ok);
	}
	.actions {
		display: flex;
		gap: var(--space-2);
		flex-wrap: wrap;
	}
	.delete {
		margin-left: auto;
	}
</style>
