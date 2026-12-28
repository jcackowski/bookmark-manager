<script lang="ts">
	import ImageIcon from '@lucide/svelte/icons/image';
	import BackupsPanel from './BackupsPanel.svelte';
	import SyncPanel from './SyncPanel.svelte';
	import ThemeSwitch from './ThemeSwitch.svelte';
	import TransferPanel from './TransferPanel.svelte';
	import type { BackupState } from '#lib/ui/backup.svelte.ts';
	import type { SyncState } from '#lib/ui/sync.svelte.ts';

	/**
	 * Settings, in the main pane under its toolbar: Appearance (the theme), Import and export, Sync where
	 * this build has it, Backups where there's anywhere to keep them, Page images where this build can read other
	 * sites' pages (`imagesAllowed` is null where it can't), and a link to the source code.
	 */
	let {
		sync,
		backups,
		imagesAllowed,
		onallowimages,
		onshowfolder
	}: {
		sync: SyncState | null;
		backups: BackupState;
		imagesAllowed: boolean | null;
		onallowimages: () => void;
		onshowfolder: (id: string) => void;
	} = $props();

	const id = $props.id();
</script>

<div class="settings">
	<section aria-labelledby="{id}-appearance">
		<h3 id="{id}-appearance">Appearance</h3>
		<ThemeSwitch labelledby="{id}-appearance" />
	</section>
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
	{#if sync || backups.offered}
		<section id="backups-settings" aria-labelledby="{id}-backups">
			<h3 id="{id}-backups">Backups</h3>
			<BackupsPanel {sync} {backups} />
		</section>
	{/if}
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
	<section aria-labelledby="{id}-source">
		<h3 id="{id}-source">Source code</h3>
		<p class="hint">Bookmark Manager is open source, under the AGPL-3.0 license. <a href="https://github.com/jcackowski/bookmark-manager" target="_blank" rel="noopener noreferrer">View the code on GitHub</a></p>
	</section>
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
