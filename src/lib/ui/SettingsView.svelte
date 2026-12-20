<script lang="ts">
	import ImageIcon from '@lucide/svelte/icons/image';
	import RecoveryPanel from '#lib/ui/RecoveryPanel.svelte';
	import SyncPanel from '#lib/ui/SyncPanel.svelte';
	import TransferPanel from '#lib/ui/TransferPanel.svelte';
	import type { SyncState } from '#lib/ui/sync.svelte.ts';

	/**
	 * Settings, in the main pane under its toolbar: Import and export, Sync where this build has it, Recover, and Page images where
	 * this build can read other sites' pages (`imagesAllowed` is null where it can't).
	 */
	let {
		sync,
		imagesAllowed,
		onallowimages,
		onshowfolder
	}: {
		sync: SyncState | null;
		imagesAllowed: boolean | null;
		onallowimages: () => void;
		onshowfolder: (id: string) => void;
	} = $props();

	const id = $props.id();
</script>

<div class="settings">
	<section aria-labelledby="{id}-transfer">
		<h3 id="{id}-transfer">Import and export</h3>
		<TransferPanel onshow={onshowfolder} />
	</section>
	{#if sync}
		<section id="sync-settings" aria-labelledby="{id}-sync">
			<h3 id="{id}-sync">Sync</h3>
			<SyncPanel {sync} />
		</section>
	{/if}
	<section aria-labelledby="{id}-recover">
		<h3 id="{id}-recover">Recover</h3>
		<RecoveryPanel {sync} />
	</section>
	{#if imagesAllowed !== null}
		<section aria-labelledby="{id}-images">
			<h3 id="{id}-images">Page images</h3>
			{#if imagesAllowed}
				<p class="hint">On. Pages you save are read for their preview images and titles. To turn this off, remove the extension's access to all sites in your browser's extension settings.</p>
			{:else}
				<p id="{id}-images-hint" class="hint">Reads the pages you save to find their preview images and titles. Your browser asks first.</p>
				<button type="button" aria-describedby="{id}-images-hint" onclick={onallowimages}><ImageIcon />Show page images</button>
			{/if}
		</section>
	{/if}
</div>

<style>
	.settings {
		max-width: 40rem;
		padding: var(--space-2) var(--space-4) var(--space-6);
	}
	section {
		padding: var(--space-4) 0;
	}
	section + section {
		border-top: 1px solid var(--line);
	}
	h3 {
		font-family: var(--font-read);
		font-size: var(--step-1);
		font-weight: 600;
		margin: 0 0 var(--space-3);
	}
	.hint {
		margin: 0 0 var(--space-3);
	}
</style>
