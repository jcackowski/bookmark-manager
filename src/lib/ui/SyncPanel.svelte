<script lang="ts">
	import { createSubscriber } from 'svelte/reactivity';
	import { ago } from '#lib/core/time.ts';
	import type { SyncState } from '#lib/ui/sync.svelte.ts';

	/** Sync's place in the manager: connect, the status line, Sync now, disconnect. */
	let { sync }: { sync: SyncState } = $props();
	const id = $props.id();

	/** The time, read reactively: anything showing it is redone every 30 seconds while it's on screen. */
	const subscribe = createSubscriber((update) => {
		const timer = setInterval(update, 30_000);
		return () => clearInterval(timer);
	});
	const clock = {
		get now() {
			subscribe();
			return Date.now();
		}
	};

	const service = $derived(sync.connector.service);
	const status = $derived.by(() => {
		if (sync.phase === 'syncing') return 'Syncing…';
		if (sync.phase === 'connecting') return `Waiting for the ${service} sign-in…`;
		if (sync.phase === 'expired') return 'Sync is paused.';
		const when = sync.last ? `Synced ${ago(sync.last, clock.now)}.` : 'Not synced yet.';
		return sync.pending ? `${when} Changes are waiting to sync.` : when;
	});
</script>

<section class="sync" aria-labelledby="{id}-heading">
	<h2 id="{id}-heading" class="pane-heading">Sync</h2>
	{#if sync.phase === 'off'}
		<p class="hint">Keep your bookmarks in a "Bookmark Manager" folder in your {service}, the same in every browser where you connect it.</p>
		<button type="button" onclick={() => sync.connect()}>Connect {service}</button>
	{:else}
		<p class="status" role="status">{status}</p>
		<div class="actions">
			{#if sync.phase === 'expired'}
				<button type="button" class="primary" onclick={() => sync.connect()}>Sign in again</button>
			{:else}
				<button type="button" onclick={() => sync.syncNow()} disabled={sync.phase !== 'idle' && sync.phase !== 'error'}>Sync now</button>
			{/if}
			<button type="button" onclick={() => sync.disconnect()} disabled={sync.phase === 'syncing' || sync.phase === 'connecting'}>Disconnect</button>
		</div>
	{/if}
	{#if sync.message}
		<p class={sync.phase === 'error' || sync.phase === 'expired' ? 'error' : 'hint'} role={sync.phase === 'error' || sync.phase === 'expired' ? 'alert' : undefined}>{sync.message}</p>
	{/if}
</section>

<style>
	.sync {
		padding: var(--space-3) var(--space-2) 0;
		margin-top: var(--space-3);
		border-top: 1px solid var(--line);
	}
	.pane-heading {
		font-size: var(--step--1);
		font-weight: 600;
		color: var(--text-2);
		margin: 0 0 var(--space-2);
	}
	p {
		margin: 0 0 var(--space-2);
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
</style>
