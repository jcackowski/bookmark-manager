<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import { untrack } from 'svelte';
	import type { ServerLogin, SyncConnector } from '#lib/platform.ts';
	import ServiceLogo from './ServiceLogo.svelte';

	/**
	 * Connects a service on the person's own server: the folder's address, a username and a password. While signing in
	 * again the address stays as it is, since another folder is another connection. `problem` is why the last try failed.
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
		<label for="{id}-address">Folder address</label>
		<input id="{id}-address" type="url" bind:value={address} readonly={again} required autocomplete="url" autocapitalize="none" spellcheck="false" aria-describedby="{id}-address-hint" />
		<p id="{id}-address-hint" class="hint">
			{again ? 'To use another folder, go back and disconnect first.' : 'A folder that already exists on the server, such as https://cloud.example.com/remote.php/dav/files/ann/Bookmarks/. In Nextcloud, the start of it is in Files, under Files settings.'}
		</p>
	</div>
	<div class="field">
		<label for="{id}-user">Username</label>
		<input id="{id}-user" bind:value={user} required autocomplete="username" autocapitalize="none" spellcheck="false" />
	</div>
	<div class="field">
		<label for="{id}-password">Password</label>
		<input id="{id}-password" type="password" bind:value={password} required autocomplete="current-password" aria-describedby="{id}-password-hint" />
		<p id="{id}-password-hint" class="hint">Use an app password if your server offers them: you can cancel it there without changing your own. It's kept on this device, unencrypted, until you disconnect.</p>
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
