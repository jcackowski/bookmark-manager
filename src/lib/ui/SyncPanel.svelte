<script lang="ts">
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Unplug from '@lucide/svelte/icons/unplug';
	import { createSubscriber } from 'svelte/reactivity';
	import { ago } from '#lib/core/time.ts';
	import ServiceLogo from '#lib/ui/ServiceLogo.svelte';
	import SyncDot from '#lib/ui/SyncDot.svelte';
	import type { SyncState } from '#lib/ui/sync.svelte.ts';

	/**
	 * Sync's part of Settings: the service with its logo and status dot, when it last synced, connect, Sync now and
	 * disconnect. The section heading is Settings'.
	 */
	let { sync }: { sync: SyncState } = $props();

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
	/** When it last synced; what it's doing now is the dot's job. */
	const when = $derived.by(() => {
		if (sync.phase === 'connecting') return `Waiting for the ${service} sign-in…`;
		return sync.last ? `Last synced ${ago(sync.last, clock.now)}.` : 'Not synced yet.';
	});
</script>

<div class="sync">
	<div class="service">
		<ServiceLogo id={sync.connector.id} />
		<div>
			<p class="name">{service}</p>
			<p class="state" role="status"><SyncDot badge={sync.badge} /></p>
		</div>
	</div>
	{#if sync.phase === 'off'}
		<p class="hint">Keep your bookmarks in a "Bookmark Manager" folder in your {service}, the same in every browser where you connect it.</p>
		<button type="button" onclick={() => sync.connect()}>Connect {service}</button>
	{:else}
		<p class="hint">{when}</p>
		<div class="actions">
			{#if sync.phase === 'expired'}
				<button type="button" class="primary" onclick={() => sync.connect()}>Sign in again</button>
			{:else}
				<button type="button" onclick={() => sync.syncNow()} disabled={sync.phase !== 'idle' && sync.phase !== 'error'}><RefreshCw />Sync now</button>
			{/if}
			<button type="button" onclick={() => sync.disconnect()} disabled={sync.phase === 'syncing' || sync.phase === 'connecting'}><Unplug />Disconnect</button>
		</div>
		<p class="hint">Disconnecting keeps your bookmarks on this device and in your {service}.</p>
	{/if}
	{#if sync.message}
		<p class={sync.phase === 'error' || sync.phase === 'expired' ? 'error' : 'hint'} role={sync.phase === 'error' || sync.phase === 'expired' ? 'alert' : undefined}>{sync.message}</p>
	{/if}
</div>

<style>
	p {
		margin: 0 0 var(--space-2);
	}
	.service {
		--logo-size: var(--target);
		display: flex;
		align-items: center;
		gap: var(--space-3);
		margin-bottom: var(--space-3);
	}
	.service p {
		margin: 0;
	}
	.name {
		font-weight: 600;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		margin-bottom: var(--space-2);
	}
</style>
