<script lang="ts">
	import { untrack } from 'svelte';
	import { createTag, findTag, liveTag, mergeTags, renameTag } from '#lib/core/library.ts';
	import type { TagRecord } from '#lib/core/types.ts';
	import Dialog from '#lib/ui/Dialog.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/**
	 * Makes a tag on no bookmarks yet (no `tagId`), or renames the tag `tagId`: one change, which every bookmark with it
	 * shows. Renaming to a name another tag has offers to merge the two instead; nothing changes unless that's chosen.
	 */
	let {
		tagId,
		oncreated,
		onmerged,
		onclose
	}: {
		tagId?: string;
		/** A new tag was made; gets its id. */
		oncreated?: (id: string) => void;
		/** The tag was merged into the one that had the name; gets that tag. */
		onmerged?: (into: TagRecord) => void;
		onclose: () => void;
	} = $props();

	const lib = getLibrary();
	const id = $props.id();
	// The form starts from the tag as it was when the dialog opened.
	const fromName = untrack(() => (tagId ? (liveTag(lib.library, tagId)?.name ?? '') : ''));
	let name = $state(fromName);
	let error = $state('');
	/** The other tag that has the name typed, once Rename found it. */
	let clash = $state<TagRecord | null>(null);

	async function save(e: SubmitEvent, close: () => void) {
		e.preventDefault();
		error = '';
		clash = null;
		try {
			if (!tagId) {
				await lib.apply((l, now) => createTag(l, name, now));
				const made = findTag(lib.library, name);
				close();
				if (made) oncreated?.(made.id);
				return;
			}
			const other = findTag(lib.library, name);
			if (other && other.id !== tagId) {
				clash = other;
				return;
			}
			await lib.apply((l, now) => renameTag(l, tagId, name, now));
			close();
		} catch (err) {
			error = (err as Error).message;
		}
	}

	async function merge(close: () => void) {
		const into = clash;
		if (!tagId || !into) return;
		error = '';
		try {
			await lib.apply((l, now) => mergeTags(l, tagId, into.id, now));
			close();
			onmerged?.(into);
		} catch (err) {
			clash = null;
			error = (err as Error).message;
		}
	}
</script>

<Dialog title={tagId ? 'Rename tag' : 'New tag'} {onclose}>
	{#snippet children(close)}
		<form onsubmit={(e) => save(e, close)} novalidate>
			<div class="field">
				<label for="{id}-name">Name</label>
				<!-- svelte-ignore a11y_autofocus -->
				<input
					id="{id}-name"
					bind:value={name}
					autocomplete="off"
					required
					autofocus
					aria-describedby="{id}-error"
					oninput={() => {
						clash = null;
						error = '';
					}}
				/>
			</div>
			<p id="{id}-error" class="error" role="alert">{error}</p>
			{#if clash}
				<div class="clash" role="alert">
					<p>There's already a tag called “{clash.name}”. Merge into it? Bookmarks with “{fromName}” get “{clash.name}”, and “{fromName}” is deleted.</p>
					<button type="button" class="primary" onclick={() => merge(close)}>Merge into “{clash.name}”</button>
				</div>
			{/if}
			<div class="actions">
				<button type="submit" class={clash ? undefined : 'primary'}>{tagId ? 'Rename' : 'Create tag'}</button>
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
	.clash {
		margin-bottom: var(--space-4);
	}
	.clash p {
		margin-top: 0;
	}
</style>
