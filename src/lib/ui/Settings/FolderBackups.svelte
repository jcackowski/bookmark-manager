<script lang="ts">
	import Folder from '@lucide/svelte/icons/folder';
	import FolderX from '@lucide/svelte/icons/folder-x';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import { ago } from '#lib/core/time.ts';
	import type { BackupState } from '#lib/ui/backup.svelte.ts';
	import type { SyncBadge } from '#lib/ui/sync.svelte.ts';
	import SyncDot from '#lib/ui/SyncDot.svelte';
	import BackupList from './BackupList.svelte';
	import { clock } from './clock.ts';
	import { keepingFocus } from './keep-focus.ts';

	/** The backup folder on this device: choosing it, how its backups are doing with what to do about a problem, and its backups. */
	let { backups, everywhere }: { backups: BackupState; everywhere: boolean } = $props();

	let panel: HTMLDivElement | undefined = $state();
	const keeping = (run: () => Promise<void>) => keepingFocus(() => panel, run);

	const badge = $derived<SyncBadge>(
		backups.phase === 'paused' ? { tone: 'warn', label: 'Paused', pulse: false } : backups.phase === 'error' ? { tone: 'error', label: 'Backup failed', pulse: false } : { tone: 'ok', label: 'Backing up daily', pulse: false }
	);
</script>

<div class="folder" role="group" aria-label="Backups to a folder" tabindex="-1" bind:this={panel}>
	<div class="place">
		<span class="icon"><Folder aria-hidden="true" /></span>
		<div class="about">
			<p class="name">{backups.phase === 'off' ? 'A folder on this device' : backups.name || 'Backup folder'}</p>
			{#if backups.phase === 'off'}
				<p class="hint">Works with or without sync.</p>
			{:else}
				<p role="status"><SyncDot {badge} /></p>
			{/if}
		</div>
		{#if backups.phase === 'off'}
			<button type="button" onclick={() => keeping(() => backups.choose())}>Choose folder…</button>
		{/if}
	</div>
	{#if backups.phase !== 'off'}
		{#if backups.last}<p class="hint">Last backup {ago(backups.last, clock.now)}.</p>{/if}
		{#if backups.phase === 'paused'}
			<p>Your browser needs you to allow access to this folder again. Pick “Allow on every visit” if it's offered, so backups don't pause next time.</p>
		{/if}
	{/if}
	{#if backups.message}<p class="error" role="alert">{backups.message}</p>{/if}
	{#if backups.unpicked}
		<p class="hint" role="status">No folder was chosen. If your browser refused one, try a folder inside Documents: browsers keep apps out of some system folders.</p>
	{/if}
	{#if backups.phase !== 'off'}
		<div class="actions">
			{#if backups.phase === 'paused'}
				<button type="button" class="primary" onclick={() => keeping(() => backups.allow())}>Allow access</button>
			{:else if backups.phase === 'error'}
				<button type="button" onclick={() => keeping(() => backups.check())}><RefreshCw />Try again</button>
				<button type="button" onclick={() => keeping(() => backups.choose())}>Choose another folder…</button>
			{/if}
			<button type="button" onclick={() => keeping(() => backups.stop())}><FolderX />Stop backing up here</button>
		</div>
		{#if backups.phase !== 'paused'}
			<BackupList place="the folder {backups.name}" version={backups.last} list={() => backups.list()} read={backups.read} {everywhere} />
		{/if}
	{/if}
</div>

<style>
	p {
		margin: 0 0 var(--space-2);
	}
	.place {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		margin-bottom: var(--space-2);
	}
	.place p {
		margin: 0;
	}
	.place button {
		flex: none;
	}
	.icon {
		flex: none;
		display: grid;
		place-items: center;
		width: var(--target);
		color: var(--text-2);
	}
	.about {
		flex: 1;
		min-width: 0;
	}
	.name {
		font-weight: 600;
		overflow-wrap: anywhere;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
</style>
