<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import Undo2 from '@lucide/svelte/icons/undo-2';
	import Unplug from '@lucide/svelte/icons/unplug';
	import { tick } from 'svelte';
	import { ago } from '#lib/core/time.ts';
	import { clock } from './clock.ts';
	import { keepingFocus } from './keep-focus.ts';
	import ServerForm from './ServerForm.svelte';
	import ServiceLogo from './ServiceLogo.svelte';
	import SyncDot from '#lib/ui/SyncDot.svelte';
	import type { ServerLogin, SyncConnector } from '#lib/platform.ts';
	import type { SyncState } from '#lib/ui/sync.svelte.ts';

	/**
	 * Sync's part of Settings: the service with its logo and status dot, when it last synced, connect, Sync now and
	 * disconnect. While sync is off and there are several services, it lists them, each with its Connect button. A
	 * service without a sign-in window of its own is connected through a form that takes the panel's place. A sync held back
	 * because it would take away many bookmarks offers Keep them and Accept the removal in place of Sync now. The section heading is Settings'.
	 */
	let { sync }: { sync: SyncState } = $props();

	/** The service on show: the connected one, or the only one there is. None while there are several to choose from. */
	const connector = $derived(sync.connector ?? (sync.connectors.length === 1 ? sync.connectors[0] : undefined));
	let panel: HTMLDivElement | undefined = $state();

	const keeping = (run: () => Promise<void>) => keepingFocus(() => panel, run);
	/** The service whose form is open. Another page connecting one puts it away. */
	let asking = $state.raw<SyncConnector | null>(null);
	const form = $derived(asking && ['off', 'connecting', 'expired'].includes(sync.phase) ? asking : null);

	function connect(c: SyncConnector) {
		if (!c.server) return void keeping(() => sync.connect(c));
		// Another service's failed try is no part of this form.
		if (sync.phase === 'off') sync.message = '';
		asking = c;
	}
	const logIn = (c: SyncConnector, login: ServerLogin) =>
		keeping(async () => {
			await sync.connect(c, login);
			if (sync.phase !== 'off' && sync.phase !== 'expired') asking = null;
		});
	/** Closes the form and puts focus back on the button that opened it. */
	async function back(c: SyncConnector) {
		asking = null;
		// A failed try isn't news any more once its form is gone.
		if (sync.phase === 'off') sync.message = '';
		await tick();
		panel?.querySelector<HTMLElement>(`[data-connect="${c.id}"]`)?.focus();
	}

	/** When it last synced; what it's doing now is the dot's job. */
	const when = $derived.by(() => {
		if (sync.phase === 'connecting') return `Waiting for the ${connector?.service} sign-in…`;
		return sync.last ? `Last synced ${ago(sync.last, clock.now)}.` : 'Not synced yet.';
	});
</script>

<div class="sync" role="group" aria-label="Sync service" tabindex="-1" bind:this={panel}>
	{#if form}
		{@const c = form}
		<ServerForm connector={c} again={sync.connector?.id === c.id && !!c.server?.known} busy={sync.phase === 'connecting'} problem={sync.message} onconnect={(login) => logIn(c, login)} onback={() => back(c)} />
	{:else}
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
						<button type="button" data-connect={c.id} aria-label="Connect {c.service}" disabled={sync.phase !== 'off'} onclick={() => connect(c)}>Connect</button>
					</li>
				{/each}
			</ul>
		{:else if sync.phase === 'off'}
			<p class="hint">Keep your bookmarks in {connector.places.file}, the same in every browser where you connect it.</p>
			<button type="button" data-connect={connector.id} onclick={() => connect(connector)}>Connect {connector.service}</button>
		{:else}
			<p class="hint">{when}</p>
			{#if sync.phase === 'held'}
				<p class="error" role="alert">{sync.message}</p>
			{/if}
			<div class="actions">
				{#if sync.phase === 'expired'}
					<button type="button" class="primary" data-connect={connector.id} onclick={() => connect(connector)}>Sign in again</button>
				{:else if sync.phase === 'held'}
					<button type="button" class="primary" onclick={() => sync.keepRemoved()}><Undo2 />Keep them</button>
					<button type="button" class="danger" onclick={() => sync.acceptRemoval()}><Check />Accept the removal</button>
				{:else}
					<button type="button" onclick={() => sync.syncNow()} disabled={sync.phase !== 'idle' && sync.phase !== 'error'}><RefreshCw />Sync now</button>
				{/if}
				<button type="button" onclick={() => keeping(() => sync.disconnect())} disabled={sync.phase === 'syncing' || sync.phase === 'connecting'}><Unplug />Disconnect</button>
			</div>
			<p class="hint">Disconnecting keeps your bookmarks on this device and in {connector.places.home}.</p>
		{/if}
		{#if sync.message && sync.phase !== 'held'}
			<p class={sync.phase === 'error' || sync.phase === 'expired' ? 'error' : 'hint'} role={sync.phase === 'error' || sync.phase === 'expired' ? 'alert' : undefined}>{sync.message}</p>
		{/if}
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
