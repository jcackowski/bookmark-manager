<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import { untrack } from 'svelte';
	import { restoreBackup, type BackupInfo } from '#lib/core/backup.ts';
	import type { FolderBackupInfo } from '#lib/core/folder-backups.ts';
	import type { Change } from '#lib/core/library.ts';
	import { readExport } from '#lib/core/transfer.ts';
	import ConfirmDialog from '#lib/ui/ConfirmDialog.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';
	import { longDay } from './long-day.ts';

	/**
	 * The daily backups in one place, behind a Show backups button, each with Restore…, which puts things back as they
	 * were that day. They're asked for when it's opened, and again whenever `version` changes.
	 */
	let {
		place,
		version,
		list,
		read,
		everywhere
	}: {
		/** The place's name, for screen readers. */
		place: string;
		version: unknown;
		list: () => Promise<(BackupInfo | FolderBackupInfo)[]>;
		read: (id: string) => Promise<string>;
		/** Whether a restore reaches other devices too, through sync. */
		everywhere: boolean;
	} = $props();

	const lib = getLibrary();
	const id = $props.id();

	const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
	const counted = (c: Change) =>
		[c.folders.length && plural(c.folders.length, 'folder', 'folders'), c.bookmarks.length && plural(c.bookmarks.length, 'bookmark', 'bookmarks'), c.tags?.length && plural(c.tags.length, 'tag', 'tags')].filter(Boolean).join(', ') || 'settings';

	let open = $state(false);
	/** What the last restore did. */
	let result = $state('');
	let restoring = $state<BackupInfo | null>(null);
	let backups = $derived.by(() => {
		void version;
		return open ? untrack(list) : null;
	});
	const reach = $derived(everywhere ? ', on every device' : '');

	/** Which other copy of the app made a backup, as its file name says; '' for this copy's own and the cloud's. */
	const madeBy = (b: BackupInfo | FolderBackupInfo) => ('mine' in b && !b.mine ? `From another copy of the app (${b.copy})` : '');

	async function restore(b: BackupInfo) {
		const { change } = readExport(await read(b.id));
		const saved = await lib.apply((l, now) => restoreBackup(l, change, now));
		const any = saved.folders.length || saved.bookmarks.length || saved.tags?.length || saved.settings?.length;
		result = any ? `Restored ${counted(saved)} from ${longDay(b.day)}.` : `Everything in the backup from ${longDay(b.day)} is already as it was.`;
	}
</script>

<button type="button" class="toggle" aria-expanded={open} aria-controls="{id}-list" onclick={() => (open = !open)}
	><ChevronRight />{open ? 'Hide backups' : 'Show backups'}<span class="visually-hidden"> in {place}</span></button
>
<div id="{id}-list" hidden={!open}>
	{#if backups}
		{#await backups}
			<p class="hint">Looking for backups…</p>
		{:then found}
			{#if found.length === 0}
				<p class="hint">No backups yet.</p>
			{:else}
				<p class="hint">Restoring puts folders, bookmarks and tags back as they were that day{reach}, including what was deleted since. Anything added since stays.</p>
				<ul>
					{#each found as b (b.id)}
						{@const by = madeBy(b)}
						<li>
							<div class="about">
								<p class="day">{longDay(b.day)}</p>
								{#if by}<p class="hint">{by}</p>{/if}
							</div>
							<button type="button" aria-label="Restore the backup from {longDay(b.day)}{by && `, ${by}`}" onclick={() => (restoring = b)}><RotateCcw />Restore…</button>
						</li>
					{/each}
				</ul>
			{/if}
		{:catch err}
			<p class="error" role="alert">Couldn't list the backups: {err.message}</p>
			<button type="button" onclick={() => (backups = list())}>Try again</button>
		{/await}
	{/if}
</div>
<p class="hint result" role="status">{result}</p>

{#if restoring}
	{@const b = restoring}
	<ConfirmDialog
		title="Restore the backup from {longDay(b.day)}?"
		message="Folders, bookmarks and tags that were deleted, moved to Trash or changed since go back to how they were that day{reach}. Anything added since stays."
		confirmLabel="Restore"
		onconfirm={() => restore(b)}
		onclose={() => (restoring = null)}
	/>
{/if}

<style>
	p {
		margin: 0 0 var(--space-2);
	}
	/* Quieter than the place's own buttons, its arrow flush with the text above. */
	.toggle {
		padding: 0 var(--space-2) 0 0;
		border-color: transparent;
		background: none;
		color: var(--text-2);
		margin-bottom: var(--space-1);
	}
	.toggle :global(svg) {
		transition: rotate 150ms var(--ease-out);
	}
	.toggle[aria-expanded='true'] :global(svg) {
		rotate: 90deg;
	}
	@media (hover: hover) {
		.toggle:hover {
			background: none;
			color: var(--text);
		}
	}
	ul {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) 0;
		border-top: 1px solid var(--line);
	}
	li p {
		margin: 0;
	}
	.about {
		flex: 1;
		min-width: 0;
	}
	.day {
		font-weight: 500;
	}
	li button {
		flex: none;
	}
	.result {
		margin: var(--space-2) 0 0;
	}
	.result:empty {
		display: none;
	}
</style>
