<script lang="ts">
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import { untrack } from 'svelte';
	import { restoreBackup, type BackupInfo } from '#lib/core/backup.ts';
	import type { Change } from '#lib/core/library.ts';
	import { readExport } from '#lib/core/transfer.ts';
	import ConfirmDialog from '#lib/ui/ConfirmDialog.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';
	import type { SyncState } from '#lib/ui/sync.svelte.ts';

	/**
	 * The daily backups in the cloud, under Sync in Settings, each with Restore…, which puts things back as they were
	 * that day.
	 */
	let { sync }: { sync: SyncState } = $props();

	const lib = getLibrary();
	const id = $props.id();

	const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
	const counted = (c: Change) =>
		[c.folders.length && plural(c.folders.length, 'folder', 'folders'), c.bookmarks.length && plural(c.bookmarks.length, 'bookmark', 'bookmarks'), c.tags?.length && plural(c.tags.length, 'tag', 'tags')].filter(Boolean).join(', ') || 'settings';

	/** What the last restore did. */
	let result = $state('');

	const connected = $derived(sync.phase !== 'off');
	/** When sync last finished: a sync may have made a backup, so the list is asked for again. */
	const synced = $derived(sync.last);
	/** The backups, asked of the cloud when this opens, sync connects or a sync finishes, and on Try again. */
	let backups = $derived.by<Promise<BackupInfo[]> | null>(() => {
		void synced;
		return connected ? untrack(() => sync.backups()) : null;
	});
	let restoring = $state<BackupInfo | null>(null);

	const longDay = (day: string) => new Date(`${day}T12:00:00.000Z`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

	async function restore(b: BackupInfo) {
		const { change } = readExport(await sync.readBackup(b.id));
		const saved = await lib.apply((l, now) => restoreBackup(l, change, now));
		const any = saved.folders.length || saved.bookmarks.length || saved.tags?.length || saved.settings?.length;
		result = any ? `Restored ${counted(saved)} from ${longDay(b.day)}.` : `Everything in the backup from ${longDay(b.day)} is already as it was.`;
	}
</script>

<div class="backups">
	<h4 id="{id}-backups">Daily backups</h4>
	{#if !backups}
		<p class="hint">With sync on, a copy of your bookmarks is kept {sync.connectors.length === 1 ? `in ${sync.connectors[0]!.places.home}` : 'with the service you connect'} each day: the last 7 days, and one a week for 4 weeks before that.</p>
	{:else}
		{#await backups}
			<p class="hint">Looking for backups…</p>
		{:then list}
			{#if list.length === 0}
				<p class="hint">No backups yet. The first is made on the next sync.</p>
			{:else}
				<p class="hint">In {sync.connector?.places.backups}: the last 7 days, and one a week for 4 weeks before that. Restoring puts folders, bookmarks and tags back as they were that day, on every device, including what was deleted since. Anything added since stays.</p>
				<ul class="list" aria-labelledby="{id}-backups">
					{#each list as b (b.id)}
						<li>
							<p class="name">{longDay(b.day)}</p>
							<button type="button" aria-label="Restore the backup from {longDay(b.day)}" onclick={() => (restoring = b)}><RotateCcw />Restore…</button>
						</li>
					{/each}
				</ul>
			{/if}
		{:catch err}
			<p class="error" role="alert">Couldn't list the backups: {err.message}</p>
			<button type="button" onclick={() => (backups = sync.backups())}>Try again</button>
		{/await}
	{/if}
	<p class="hint" role="status">{result}</p>
</div>

{#if restoring}
	{@const b = restoring}
	<ConfirmDialog
		title="Restore the backup from {longDay(b.day)}?"
		message="Folders, bookmarks and tags that were deleted, moved to Trash or changed since go back to how they were that day, on every device. Anything added since stays."
		confirmLabel="Restore"
		onconfirm={() => restore(b)}
		onclose={() => (restoring = null)}
	/>
{/if}

<style>
	.backups {
		margin-top: var(--space-4);
	}
	h4 {
		font-size: var(--step-0);
		font-weight: 600;
		margin: 0 0 var(--space-2);
	}
	p {
		margin: 0 0 var(--space-2);
	}
	.list {
		list-style: none;
		margin: 0 0 var(--space-2);
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) 0;
		border-bottom: 1px solid var(--line);
	}
	.name {
		flex: 1;
		min-width: 0;
		margin: 0;
		font-weight: 500;
	}
	li button {
		flex: none;
	}
	[role='status']:empty {
		display: none;
	}
</style>
