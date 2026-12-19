<script lang="ts">
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import FolderIcon from '@lucide/svelte/icons/folder';
	import Inbox from '@lucide/svelte/icons/inbox';
	import { folderPath, type Library } from '#lib/core/library.ts';
	import { UNSORTED_ID } from '#lib/core/types.ts';
	import FolderChooser from '#lib/ui/FolderChooser.svelte';

	/**
	 * A field showing the chosen folder; it opens the folder chooser, where clicking a folder chooses it. Focus comes
	 * back to the field when the chooser closes.
	 */
	interface Props {
		/** The field's id. Its label must have the id `${id}-label`: the field is named by the label and the folder. */
		id: string;
		library: Library;
		/** The chosen folder's id. */
		value: string;
		onchange: (id: string) => void;
	}

	let { id, library, value, onchange }: Props = $props();

	let open = $state(false);
	let field: HTMLButtonElement | undefined = $state();

	const label = $derived(folderPath(library, value));
</script>

<button
	type="button"
	{id}
	class="field"
	aria-haspopup="dialog"
	aria-labelledby="{id}-label {id}-path"
	bind:this={field}
	onclick={() => (open = true)}
>
	{#if value === UNSORTED_ID}<Inbox />{:else}<FolderIcon />{/if}
	<span class="path" id="{id}-path">{label}</span>
	<ChevronDown />
</button>

{#if open}
	<FolderChooser
		title="Choose a folder"
		{library}
		kind="bookmark"
		{value}
		onchoose={(into) => {
			if (into && into !== value) onchange(into);
		}}
		onclose={() => {
			open = false;
			field?.focus();
		}}
	/>
{/if}

<style>
	/* The field looks like the text inputs around it, with the folder's icon and a chevron for the list. */
	.field {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		padding: 0 var(--space-3);
		text-align: start;
		font-weight: 400;
	}
	.field > :global(svg) {
		flex: none;
		color: var(--text-2);
	}
	.path {
		flex: 1;
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
</style>
