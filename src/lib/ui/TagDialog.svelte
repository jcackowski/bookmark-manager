<script lang="ts">
	import { untrack } from 'svelte';
	import { liveTag, renameTag } from '#lib/core/library.ts';
	import Dialog from '#lib/ui/Dialog.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/** Renames the tag `tagId`: one change, which every bookmark with it shows. */
	let { tagId, onclose }: { tagId: string; onclose: () => void } = $props();

	const lib = getLibrary();
	const id = $props.id();
	// The form starts from the tag as it was when the dialog opened.
	let name = $state(untrack(() => liveTag(lib.library, tagId)?.name ?? ''));
	let error = $state('');

	async function save(e: SubmitEvent, close: () => void) {
		e.preventDefault();
		error = '';
		try {
			await lib.apply((l, now) => renameTag(l, tagId, name, now));
			close();
		} catch (err) {
			error = (err as Error).message;
		}
	}
</script>

<Dialog title="Rename tag" {onclose}>
	{#snippet children(close)}
		<form onsubmit={(e) => save(e, close)} novalidate>
			<div class="field">
				<label for="{id}-name">Name</label>
				<!-- svelte-ignore a11y_autofocus -->
				<input id="{id}-name" bind:value={name} autocomplete="off" required autofocus aria-describedby="{id}-error" />
			</div>
			<p id="{id}-error" class="error" role="alert">{error}</p>
			<div class="actions">
				<button type="submit" class="primary">Rename</button>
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
