<script lang="ts">
	import { untrack } from 'svelte';
	import { editBookmark, editFolder, folderOptions, homeOf, liveFolder } from '#lib/core/library.ts';
	import { shownTitle } from '#lib/core/types.ts';
	import Dialog from '#lib/ui/Dialog.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/**
	 * Moves a folder (into another folder or the top level) or a bookmark (into another folder): the way to move
	 * things without dragging. `ondone` gets the folder it went into, or null for the top level.
	 */
	let { kind, id, ondone, onclose }: { kind: 'folder' | 'bookmark'; id: string; ondone: (into: string | null) => void; onclose: () => void } = $props();

	const lib = getLibrary();
	const fieldId = $props.id();
	// The form starts from where it is when the dialog opens.
	const start = untrack(() => {
		if (kind === 'folder') {
			const f = liveFolder(lib.library, id);
			return { name: f?.name ?? '', place: f?.parentId ?? '' };
		}
		const b = lib.library.bookmarks.get(id);
		return { name: b ? shownTitle(b) : '', place: b ? homeOf(lib.library, b) : '' };
	});
	let place = $state(start.place);
	let error = $state('');
	const options = $derived(folderOptions(lib.library, kind === 'folder' ? id : undefined));

	async function move(e: SubmitEvent, close: () => void) {
		e.preventDefault();
		error = '';
		try {
			const into = place === '' ? null : place;
			if (kind === 'folder') await lib.apply((l, now) => editFolder(l, id, { parentId: into }, now));
			else await lib.apply((l, now) => editBookmark(l, id, { folderId: into ?? undefined }, now));
			ondone(into);
			close();
		} catch (err) {
			error = (err as Error).message;
		}
	}
</script>

<Dialog title={`Move "${start.name}"`} {onclose}>
	{#snippet children(close)}
		<form onsubmit={(e) => move(e, close)} novalidate>
			<div class="field">
				<label for="{fieldId}-place">Move to</label>
				<!-- svelte-ignore a11y_autofocus -->
				<select id="{fieldId}-place" bind:value={place} autofocus aria-describedby="{fieldId}-error">
					{#if kind === 'folder'}<option value="">Top level</option>{/if}
					{#each options as o (o.id)}
						<option value={o.id}>{o.label}</option>
					{/each}
				</select>
			</div>
			<p id="{fieldId}-error" class="error" role="alert">{error}</p>
			<div class="actions">
				<button type="submit" class="primary">Move</button>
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
