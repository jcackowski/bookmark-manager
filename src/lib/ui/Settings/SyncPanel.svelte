<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import Unplug from '@lucide/svelte/icons/unplug';
	import { tick } from 'svelte';
	import { createSubscriber } from 'svelte/reactivity';
	import { ago } from '#lib/core/time.ts';
	import ServiceLogo from './ServiceLogo.svelte';
	import SyncDot from '#lib/ui/SyncDot.svelte';
	import type { SyncConnector } from '#lib/platform.ts';
	import type { SyncState } from '#lib/ui/sync.svelte.ts';

	/**
	 * Sync's part of Settings: the service with its logo and status dot, when it last synced, connect, Sync now and
	 * disconnect. While sync is off and there are several services, it lists them, each with its Connect button. A sync held back because it would take away many bookmarks offers Keep them and Accept the removal
	 * in place of Sync now. The section heading is Settings'.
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

	/** The service on show: the connected one, or the only one there is. None while there are several to choose from. */
	const connector = $derived(sync.connector ?? (sync.connectors.length === 1 ? sync.connectors[0] : undefined));
	let panel: HTMLDivElement | undefined = $state();

	/** Runs an action whose button goes away with it, and keeps the focus in this panel when that happens. */
	async function keepingFocus(run: () => Promise<void>) {
		const done = run();
		const refocus = async () => {
			await tick();
			if (document.activeElement === document.body) panel?.focus({ preventScroll: true });
		};
		await refocus();
		await done;
		await refocus();
	}
	const connect = (c: SyncConnector) => keepingFocus(() => sync.connect(c));

	/** When it last synced; what it's doing now is the dot's job. */
	const when = $derived.by(() => {
		if (sync.phase === 'connecting') return `Waiting for the ${connector?.service} sign-in…`;
		return sync.last ? `Last synced ${ago(sync.last, clock.now)}.` : 'Not synced yet.';
	});
</script>

<div class="sync" role="group" aria-label="Sync service" tabindex="-1" bind:this={panel}>
	{#if connector}
		<div class="service">
			<ServiceLogo id={connector.id} />
			<div>
				<p class="name">{connector.service}</p>
				<p class="state" role="status"><SyncDot badge={sync.badge} /></p>
			</div>
		</div>
	{:else}
		<p class="state" role="status"><SyncDot badge={sync.badge} /></p>
	{/if}
	{#if !connector}
		<p class="hint">Choose where to keep your bookmarks. They're the same in every browser where you connect the same service.</p>
		<ul class="choices">
			{#each sync.connectors as c (c.id)}
				<li>
					<ServiceLogo id={c.id} />
					<div class="about">
						<p class="name">{c.service}</p>
						<p class="hint">In {c.places.file}</p>
					</div>
					<button type="button" aria-label="Connect {c.service}" disabled={sync.phase !== 'off'} onclick={() => connect(c)}>Connect</button>
				</li>
			{/each}
		</ul>
	{:else if sync.phase === 'off'}
		<p class="hint">Keep your bookmarks in {connector.places.file}, the same in every browser where you connect it.</p>
		<button type="button" onclick={() => connect(connector)}>Connect {connector.service}</button>
	{:else}
		<p class="hint">{when}</p>
		{#if sync.phase === 'held'}
			<p class="error" role="alert">{sync.message}</p>
		{/if}
		<div class="actions">
			{#if sync.phase === 'expired'}
				<button type="button" class="primary" onclick={() => connect(connector)}>Sign in again</button>
			{:else if sync.phase === 'held'}
				<button type="button" class="primary" onclick={() => sync.keepRemoved()}><Undo2 />Keep them</button>
				<button type="button" class="danger" onclick={() => sync.acceptRemoval()}><Check />Accept the removal</button>
			{:else}
				<button type="button" onclick={() => sync.syncNow()} disabled={sync.phase !== 'idle' && sync.phase !== 'error'}><RefreshCw />Sync now</button>
			{/if}
			<button type="button" onclick={() => keepingFocus(() => sync.disconnect())} disabled={sync.phase === 'syncing' || sync.phase === 'connecting'}><Unplug />Disconnect</button>
		</div>
		<p class="hint">Disconnecting keeps your bookmarks on this device and in {connector.places.home}.</p>
	{/if}
	{#if sync.message && sync.phase !== 'held'}
		<p class={sync.phase === 'error' || sync.phase === 'expired' ? 'error' : 'hint'} role={sync.phase === 'error' || sync.phase === 'expired' ? 'alert' : undefined}>{sync.message}</p>
	{/if}
</div>

<style>
	p {
		margin: 0 0 var(--space-2);
	}
	.choices {
		list-style: none;
		margin: 0 0 var(--space-2);
		padding: 0;
	}
	.choices li {
		--logo-size: var(--target);
		display: flex;
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-3) 0;
	}
	.choices li + li {
		border-top: 1px solid var(--line);
	}
	.choices p {
		margin: 0;
	}
	.choices button {
		flex: none;
	}
	.about {
		flex: 1;
		min-width: 0;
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
