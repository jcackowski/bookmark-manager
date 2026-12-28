<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import { untrack } from 'svelte';
	import type { ServerLogin, SyncConnector } from '#lib/platform.ts';
	import ServiceLogo from './ServiceLogo.svelte';

	/**
	 * Connects a service that has no sign-in window of its own: an address, a username where it has them, and a password
	 * or token, worded by the service (`server.words`). While signing in again the address stays as it is, since another
	 * one is another connection. `problem` is why the last try failed.
	 */
	let {
		connector,
		again,
		busy,
		problem,
		onconnect,
		onback
	}: { connector: SyncConnector; again: boolean; busy: boolean; problem: string; onconnect: (login: ServerLogin) => void; onback: () => void } = $props();

	const id = $props.id();
	// The form starts from what's stored as it opens.
	const known = untrack(() => connector.server?.known);
	const words = $derived(connector.server?.words);
	let address = $state(known?.address ?? '');
	let user = $state(known?.user ?? '');
	let password = $state('');

	function submit(e: SubmitEvent) {
		e.preventDefault();
		if (!busy) onconnect({ address, user, password });
	}

	/** Puts focus on the first box to fill in; after a tap on the heading, so the on-screen keyboard stays down. */
	function focusFirst(form: HTMLFormElement) {
		const first = matchMedia('(pointer: coarse)').matches ? form.querySelector<HTMLElement>('h4') : form.querySelector<HTMLElement>(untrack(() => again) ? '[type=password]' : 'input');
		first?.focus({ preventScroll: true });
	}
</script>

<form onsubmit={submit} novalidate aria-labelledby="{id}-title" {@attach focusFirst}>
	<div class="title">
		<ServiceLogo id={connector.id} />
		<h4 id="{id}-title" tabindex="-1">{again ? `Sign in to ${connector.service} again` : `Connect ${connector.service}`}</h4>
	</div>
	{#if connector.server?.note && !again}<p class="note">{connector.server.note}</p>{/if}
	<div class="field">
		<label for="{id}-address">{words?.address}</label>
		<input id="{id}-address" type="url" bind:value={address} readonly={again} required autocomplete="url" autocapitalize="none" spellcheck="false" aria-describedby="{id}-address-hint" />
		<p id="{id}-address-hint" class="hint">
			{again ? words?.addressKept : words?.addressHint}
		</p>
	</div>
	{#if words?.user}
		<div class="field">
			<label for="{id}-user">Username</label>
			<input id="{id}-user" bind:value={user} required autocomplete="username" autocapitalize="none" spellcheck="false" />
		</div>
	{/if}
	<div class="field">
		<label for="{id}-password">{words?.secret}</label>
		<input id="{id}-password" type="password" bind:value={password} required autocomplete="current-password" aria-describedby="{id}-password-hint" />
		<p id="{id}-password-hint" class="hint">
			{words?.secretHint}
			{#if words?.secretLink}<a href={words.secretLink.url} target="_blank" rel="noreferrer">{words.secretLink.text}</a>{/if}
		</p>
	</div>
	<p class="error" role="alert">{busy ? '' : problem}</p>
	<div class="actions">
		<button type="submit" class="primary" aria-disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>
		<button type="button" onclick={onback} disabled={busy}><ArrowLeft />Back</button>
	</div>
</form>

<style>
	.title {
		--logo-size: var(--target);
		display: flex;
		align-items: center;
		gap: var(--space-3);
		margin-bottom: var(--space-3);
	}
	h4 {
		margin: 0;
		font-size: var(--step-0);
		font-weight: 600;
	}
	.note {
		margin: 0 0 var(--space-4);
	}
	.hint {
		overflow-wrap: anywhere;
	}
	input:read-only {
		background: var(--surface-2);
	}
	.error {
		margin: 0 0 var(--space-3);
	}
	.error:empty {
		display: none;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
</style>
