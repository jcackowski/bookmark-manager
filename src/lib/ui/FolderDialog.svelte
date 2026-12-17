<script lang="ts">
	import { untrack } from 'svelte';
	import { addFolder, editFolder, folderOptions, liveFolder } from '#lib/core/library.ts';
	import Dialog from '#lib/ui/Dialog.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/**
	 * Makes a folder, or renames and moves one. `folderId` is the folder being edited; without it, a new folder is
	 * made inside `parentId`. `ondone` gets the id of the folder saved.
	 */
	let { folderId, parentId = null, ondone, onclose }: { folderId?: string; parentId?: string | null; ondone: (id: string) => void; onclose: () => void } = $props();

	const lib = getLibrary();
	const id = $props.id();
	// The form starts from the folder as it was when the dialog opened.
	const existing = untrack(() => (folderId ? liveFolder(lib.library, folderId) : undefined));

	let name = $state(existing?.name ?? '');
	let parent = $state(untrack(() => (existing ? (existing.parentId ?? '') : (parentId ?? ''))));
	let error = $state('');
	const options = $derived(folderOptions(lib.library, folderId));

	async function save(e: SubmitEvent, close: () => void) {
		e.preventDefault();
		error = '';
		try {
			const parentId = parent === '' ? null : parent;
			const saved = await lib.apply((l, now, newId) => (folderId ? editFolder(l, folderId, { name, parentId }, now) : addFolder(l, { name, parentId }, now, newId())));
			ondone(saved.folders[0]?.id ?? folderId ?? '');
			close();
		} catch (err) {
			error = (err as Error).message;
		}
	}
</script>

<Dialog title={folderId ? 'Edit folder' : 'New folder'} {onclose}>
	{#snippet children(close)}
		<form onsubmit={(e) => save(e, close)} novalidate>
			<div class="field">
				<label for="{id}-name">Name</label>
				<!-- svelte-ignore a11y_autofocus -->
				<input id="{id}-name" bind:value={name} autocomplete="off" required autofocus aria-describedby="{id}-error" />
			</div>
			<div class="field">
				<label for="{id}-parent">Inside</label>
				<select id="{id}-parent" bind:value={parent}>
					<option value="">Top level</option>
					{#each options as o (o.id)}
						<option value={o.id}>{o.label}</option>
					{/each}
				</select>
			</div>
			<p id="{id}-error" class="error" role="alert">{error}</p>
			<div class="actions">
				<button type="submit" class="primary">{folderId ? 'Save folder' : 'Add folder'}</button>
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
