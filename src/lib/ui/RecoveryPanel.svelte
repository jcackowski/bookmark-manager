<script lang="ts">
	import FolderIcon from '@lucide/svelte/icons/folder';
	import LinkIcon from '@lucide/svelte/icons/link';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import { untrack } from 'svelte';
	import { restoreBackup, type BackupInfo } from '#lib/core/backup.ts';
	import { deletedTogether, recentlyDeleted, undelete, type Change } from '#lib/core/library.ts';
	import { ago } from '#lib/core/time.ts';
	import { readExport } from '#lib/core/transfer.ts';
	import { shownTitle, shownUrl } from '#lib/core/types.ts';
	import ConfirmDialog from '#lib/ui/ConfirmDialog.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';
	import type { SyncState } from '#lib/ui/sync.svelte.ts';

	/**
	 * Settings' Recover: what was deleted for good, newest first, each with Bring back; and where sync is on, the daily
	 * backups in the cloud, each with Restore…, which puts things back as they were that day.
	 */
	let { sync }: { sync: SyncState | null } = $props();

	const lib = getLibrary();
	const id = $props.id();
	/** How many deleted entries show before Show all. */
	const FIRST = 10;

	interface Entry {
		kind: 'folder' | 'bookmark';
		id: string;
		name: string;
		detail: string;
		deleted: string;
	}

	const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

	const entries = $derived.by(() => {
		const l = lib.library;
		const { folders, bookmarks } = recentlyDeleted(l);
		const out: Entry[] = [
			...folders.map((f): Entry => ({ kind: 'folder', id: f.id, name: f.name, detail: `Folder with ${plural(deletedTogether(l, f.id).bookmarks.length, 'bookmark', 'bookmarks')}`, deleted: f.deleted! })),
			...bookmarks.map((b): Entry => ({ kind: 'bookmark', id: b.id, name: shownTitle(b), detail: shownUrl(b.url), deleted: b.deleted! }))
		];
		return out.sort((a, b) => b.deleted.localeCompare(a.deleted) || a.id.localeCompare(b.id));
	});
	let showAll = $state(false);
	const shown = $derived(showAll ? entries : entries.slice(0, FIRST));

	/** What happened last, said in the section's status line. */
	let result = $state('');
	let error = $state('');

	const counted = (c: Change) => {
		const parts = [c.folders.length && plural(c.folders.length, 'folder', 'folders'), c.bookmarks.length && plural(c.bookmarks.length, 'bookmark', 'bookmarks'), c.tags?.length && plural(c.tags.length, 'tag', 'tags')].filter(Boolean);
		return parts.length ? parts.join(', ') : 'nothing';
	};

	async function bringBack(e: Entry) {
		result = '';
		error = '';
		try {
			const saved = await lib.apply((l, now) => undelete(l, e.kind, e.id, now));
			result = `Brought back "${e.name}" (${counted(saved)}).`;
		} catch (err) {
			error = (err as Error).message;
		}
	}

	const connected = $derived(!!sync && sync.phase !== 'off');
	/** When sync last finished: a sync may have made a backup, so the list is asked for again. */
	const synced = $derived(sync?.last);
	/** The backups, asked of the cloud when this section opens, sync connects or a sync finishes, and on Try again. */
	let backups = $derived.by<Promise<BackupInfo[]> | null>(() => {
		void synced;
		return connected ? untrack(() => sync!.backups()) : null;
	});
	let restoring = $state<BackupInfo | null>(null);

	const longDay = (day: string) => new Date(`${day}T12:00:00.000Z`).toLocaleDateString(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC' });

	async function restore(b: BackupInfo) {
		const { change } = readExport(await sync!.readBackup(b.id));
		const saved = await lib.apply((l, now) => restoreBackup(l, change, now));
		error = '';
		result = saved.folders.length || saved.bookmarks.length || saved.tags?.length || saved.settings?.length ? `Restored ${counted(saved)} from ${longDay(b.day)}.` : `Everything in the backup from ${longDay(b.day)} is already as it was.`;
	}
</script>

<div class="recover">
	<h4 id="{id}-deleted">Deleted for good</h4>
	{#if entries.length === 0}
		<p class="hint">Nothing has been deleted for good. What you delete from Trash shows here, so you can bring it back.</p>
	{:else}
		<p class="hint">Deleted for good, here or on another device. Bringing something back puts it where it was, on every device.</p>
		<ul class="list" aria-labelledby="{id}-deleted">
			{#each shown as e (e.id)}
				<li>
					<span class="kind" aria-hidden="true">{#if e.kind === 'folder'}<FolderIcon />{:else}<LinkIcon />{/if}</span>
					<div class="text">
						<p class="name">{e.name}</p>
						<p class="meta"><span class="detail">{e.detail}</span><span>deleted {ago(e.deleted, Date.now())}</span></p>
					</div>
					<button type="button" aria-label="Bring back {e.name}" onclick={() => bringBack(e)}><RotateCcw />Bring back</button>
				</li>
			{/each}
		</ul>
		{#if entries.length > FIRST}
			<button type="button" class="more" onclick={() => (showAll = !showAll)}>{showAll ? 'Show fewer' : `Show all ${entries.length}`}</button>
		{/if}
	{/if}

	<h4 id="{id}-backups">Daily backups</h4>
	{#if !sync || sync.phase === 'off'}
		<p class="hint">With sync on, a copy of your bookmarks is kept in your {sync?.connector.service ?? 'cloud storage'} each day: the last 7 days, and one a week for 4 weeks before that.</p>
	{:else if backups}
		{#await backups}
			<p class="hint">Looking for backups…</p>
		{:then list}
			{#if list.length === 0}
				<p class="hint">No backups yet. The first is made on the next sync.</p>
			{:else}
				<p class="hint">In the "Backups" folder inside "Bookmark Manager" in your {sync.connector.service}. Restoring puts folders, bookmarks and tags back as they were that day, on every device. Anything added since stays.</p>
				<ul class="list" aria-labelledby="{id}-backups">
					{#each list as b (b.id)}
						<li>
							<div class="text"><p class="name">{longDay(b.day)}</p></div>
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

	<p class={error ? 'error' : 'hint'} role="status">{error || result}</p>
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
	h4 {
		font-size: var(--step-0);
		font-weight: 600;
		margin: 0 0 var(--space-2);
	}
	h4:not(:first-child) {
		margin-top: var(--space-4);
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
	.kind {
		display: grid;
		place-items: center;
		flex: none;
		color: var(--text-2);
	}
	.text {
		flex: 1;
		min-width: 0;
	}
	.name {
		margin: 0;
		font-weight: 500;
		overflow-wrap: anywhere;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-3);
		margin: 0;
		color: var(--text-2);
		font-size: var(--step--1);
	}
	.detail {
		max-width: 100%;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	li button {
		flex: none;
	}
	.more {
		margin-bottom: var(--space-2);
	}
	[role='status']:empty {
		display: none;
	}
</style>
