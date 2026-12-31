<script lang="ts">
	import Tip from '#lib/ui/Tip.svelte';
	import FolderInput from '@lucide/svelte/icons/folder-input';
	import ListChecks from '@lucide/svelte/icons/list-checks';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import X from '@lucide/svelte/icons/x';

	/**
	 * The batch actions for the chosen folders or bookmarks, shown while any are chosen or select mode is on: how
	 * many, Move to…, Move to Trash, Select all, and Clear selection. The count is announced as it changes.
	 */
	let {
		kind,
		count,
		onmove,
		ontrash,
		onall,
		onclear
	}: {
		kind: 'folder' | 'bookmark';
		count: number;
		onmove: () => void;
		ontrash: () => void;
		onall: () => void;
		onclear: () => void;
	} = $props();

	const noun = $derived(kind === 'folder' ? (count === 1 ? 'folder' : 'folders') : count === 1 ? 'bookmark' : 'bookmarks');
</script>

<div class="selection-bar" role="toolbar" aria-label="Chosen {kind === 'folder' ? 'folders' : 'bookmarks'}">
	<!-- Short enough for the drawer's width; the noun is there for screen readers. -->
	<p class="chosen" role="status">
		{#if count}{count} <span class="visually-hidden">{noun}</span> chosen{:else}None chosen{/if}
	</p>
	<Tip text="Move to…"><button type="button" class="icon-button" aria-label="Move to…" disabled={!count} onclick={onmove}><FolderInput /></button></Tip>
	<Tip text="Move to Trash"><button type="button" class="icon-button danger" aria-label="Move to Trash" disabled={!count} onclick={ontrash}><Trash2 /></button></Tip>
	<Tip text="Select all"><button type="button" class="icon-button" aria-label="Select all" onclick={onall}><ListChecks /></button></Tip>
	<Tip text="Clear selection (Escape)"><button type="button" class="icon-button" aria-label="Clear selection" aria-keyshortcuts="Escape" onclick={onclear}><X /></button></Tip>
</div>

<style>
	.selection-bar {
		display: flex;
		align-items: center;
		gap: var(--space-1);
		min-width: 0;
	}
	.chosen {
		flex: 1;
		min-width: 0;
		margin: 0;
		font-size: var(--step--1);
		font-weight: 600;
		font-variant-numeric: tabular-nums;
		white-space: nowrap;
	}
	.danger {
		color: var(--danger);
	}
	button:disabled {
		opacity: 0.4;
		cursor: default;
	}
</style>
