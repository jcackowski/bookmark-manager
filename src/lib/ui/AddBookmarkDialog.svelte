<script lang="ts">
	import { untrack } from 'svelte';
	import { addBookmark, folderOptions } from '#lib/core/library.ts';
	import Dialog from '#lib/ui/Dialog.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/** Adds a bookmark by hand: an address, an optional title, and a folder (`folderId` to start with). */
	let { folderId, ondone, onclose }: { folderId: string; ondone: (id: string) => void; onclose: () => void } = $props();

	const lib = getLibrary();
	const id = $props.id();

	let url = $state('');
	let title = $state('');
	// The dialog starts from the folder it was opened on; later changes to that prop don't reset the choice.
	let folder = $state(untrack(() => folderId));
	let error = $state('');
	const options = $derived(folderOptions(lib.library));

	async function save(e: SubmitEvent, close: () => void) {
		e.preventDefault();
		error = '';
		try {
			const saved = await lib.apply((l, now, newId) => addBookmark(l, { url, title, folderId: folder }, now, newId()));
			const added = saved.bookmarks[0];
			if (added) ondone(added.id);
			close();
		} catch (err) {
			error = (err as Error).message;
		}
	}
</script>

<Dialog title="Add bookmark" {onclose}>
	{#snippet children(close)}
		<form onsubmit={(e) => save(e, close)} novalidate>
			<div class="field">
				<label for="{id}-url">Address</label>
				<!-- svelte-ignore a11y_autofocus -->
				<input id="{id}-url" bind:value={url} type="url" inputmode="url" autocomplete="off" required autofocus placeholder="https://" aria-describedby="{id}-error" />
			</div>
			<div class="field">
				<label for="{id}-title">Title</label>
				<input id="{id}-title" bind:value={title} autocomplete="off" aria-describedby="{id}-title-hint" />
				<p id="{id}-title-hint" class="hint">Optional. Without one, the address is shown.</p>
			</div>
			<div class="field">
				<label for="{id}-folder">Folder</label>
				<select id="{id}-folder" bind:value={folder}>
					{#each options as o (o.id)}
						<option value={o.id}>{o.label}</option>
					{/each}
				</select>
			</div>
			<p id="{id}-error" class="error" role="alert">{error}</p>
			<div class="actions">
				<button type="submit" class="primary">Add bookmark</button>
				<button type="button" onclick={close}>Cancel</button>
			</div>
		</form>
	{/snippet}
</Dialog>

<style>
	.actions {
		display: flex;
		gap: var(--space-2);
		flex-wrap: wrap;
	}
	.error:empty {
		display: none;
	}
</style>
