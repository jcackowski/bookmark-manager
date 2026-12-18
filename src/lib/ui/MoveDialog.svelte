<script lang="ts">
	import { untrack } from 'svelte';
	import { folderOptions, folderPlaces, homeOf, liveFolder, moveBookmarks, moveFolders } from '#lib/core/library.ts';
	import { shownTitle } from '#lib/core/types.ts';
	import Dialog from '#lib/ui/Dialog.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/**
	 * Moves folders (into another folder or the top level) or bookmarks (into another folder): the way to move things
	 * without dragging, for one or a batch. `ondone` gets the folder they went into, or null for the top level.
	 */
	let { kind, ids, ondone, onclose }: { kind: 'folder' | 'bookmark'; ids: string[]; ondone: (into: string | null) => void; onclose: () => void } = $props();

	const lib = getLibrary();
	const fieldId = $props.id();
	/** The value of the placeholder option, chosen when the batch comes from different places. */
	const CHOOSE = '?';

	// The form starts from where they are when the dialog opens: their shared place, or the placeholder.
	const start = untrack(() => {
		const l = lib.library;
		const places = ids.map((id) => {
			if (kind === 'folder') return liveFolder(l, id)?.parentId ?? '';
			const b = l.bookmarks.get(id);
			return b ? homeOf(l, b) : '';
		});
		const shared = places.every((p) => p === places[0]) ? places[0]! : CHOOSE;
		let title: string;
		if (ids.length > 1) title = `Move ${ids.length} ${kind === 'folder' ? 'folders' : 'bookmarks'}`;
		else if (kind === 'folder') title = `Move "${liveFolder(l, ids[0]!)?.name ?? ''}"`;
		else {
			const b = l.bookmarks.get(ids[0]!);
			title = `Move "${b ? shownTitle(b) : ''}"`;
		}
		return { place: shared, title };
	});
	let place = $state(start.place);
	let error = $state('');
	const options = $derived(kind === 'folder' ? folderPlaces(lib.library, ids) : folderOptions(lib.library));

	async function move(e: SubmitEvent, close: () => void) {
		e.preventDefault();
		error = '';
		if (place === CHOOSE) {
			error = `Choose where to move ${ids.length > 1 ? 'them' : 'it'}.`;
			return;
		}
		try {
			const into = place === '' ? null : place;
			if (kind === 'folder') await lib.apply((l, now) => moveFolders(l, ids, into, now));
			else await lib.apply((l, now) => moveBookmarks(l, ids, into!, now));
			ondone(into);
			close();
		} catch (err) {
			error = (err as Error).message;
		}
	}
</script>

<Dialog title={start.title} {onclose}>
	{#snippet children(close)}
		<form onsubmit={(e) => move(e, close)} novalidate>
			<div class="field">
				<label for="{fieldId}-place">Move to</label>
				<!-- svelte-ignore a11y_autofocus -->
				<select id="{fieldId}-place" bind:value={place} autofocus aria-describedby="{fieldId}-error">
					{#if start.place === CHOOSE}<option value={CHOOSE} disabled>Choose a folder…</option>{/if}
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
