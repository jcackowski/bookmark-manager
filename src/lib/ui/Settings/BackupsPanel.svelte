<script lang="ts">
	import type { BackupState } from '#lib/ui/backup.svelte.ts';
	import type { SyncState } from '#lib/ui/sync.svelte.ts';
	import BackupList from './BackupList.svelte';
	import FolderBackups from './FolderBackups.svelte';
	import { longDay } from './long-day.ts';
	import ServiceLogo from './ServiceLogo.svelte';

	/**
	 * Settings' Backups: each place daily backups go, with its last backup, any problem, and its backups to restore from:
	 * the sync service, where this build has sync, and a folder on this device, where the browser can offer one.
	 */
	let { sync, backups }: { sync: SyncState | null; backups: BackupState } = $props();

	const syncing = $derived(!!sync && sync.phase !== 'off');
	/** The service on show: the connected one, or the only one there is. */
	const connector = $derived(sync?.connector ?? (sync?.connectors.length === 1 ? sync.connectors[0] : undefined));
</script>

<p class="hint">A copy of your bookmarks is kept each day: the last 7 days, and one a week for 4 weeks before that.</p>
<ul>
	{#if sync}
		<li>
			<div class="place">
				<ServiceLogo id={connector?.id ?? ''} />
				<div class="about">
					<p class="name">{connector?.service ?? 'Your sync service'}</p>
					{#if !syncing}
						<p class="hint">Backed up daily once sync is on.</p>
					{:else}
						<p class="hint">In {connector?.places.backups}.</p>
					{/if}
				</div>
			</div>
			{#if syncing}
				<p class="hint">{sync.backupDay ? `Last backup ${longDay(sync.backupDay)}.` : 'The first backup is made after the next sync.'}</p>
				{#if sync.backupProblem}
					<p class="error" role="alert">Today's backup wasn't made: {sync.backupProblem} It's tried again on the next sync.</p>
				{/if}
				<BackupList place={connector?.service ?? ''} version={sync.last} list={() => sync.backups()} read={(id) => sync.readBackup(id)} everywhere={syncing} />
			{/if}
		</li>
	{/if}
	{#if backups.offered && backups.phase !== 'loading'}
		<li><FolderBackups {backups} everywhere={syncing} /></li>
	{/if}
</ul>

<style>
	p {
		margin: 0 0 var(--space-2);
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		padding: var(--space-3) 0;
	}
	li + li {
		border-top: 1px solid var(--line);
	}
	.place {
		--logo-size: var(--target);
		display: flex;
		align-items: center;
		gap: var(--space-3);
		margin-bottom: var(--space-2);
	}
	.place p {
		margin: 0;
	}
	.about {
		flex: 1;
		min-width: 0;
	}
	.name {
		font-weight: 600;
	}
</style>
