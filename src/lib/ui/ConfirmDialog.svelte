<script lang="ts">
	import Dialog from '#lib/ui/Dialog.svelte';

	/**
	 * Asks before something that can't be undone. `onconfirm` may fail; its message is shown and the dialog stays.
	 * `danger` styles the confirm button for deleting.
	 */
	let {
		title,
		message,
		confirmLabel,
		danger = false,
		onconfirm,
		onclose
	}: { title: string; message: string; confirmLabel: string; danger?: boolean; onconfirm: () => Promise<void>; onclose: () => void } = $props();

	let error = $state('');
	let busy = $state(false);

	async function confirm(close: () => void) {
		busy = true;
		error = '';
		try {
			await onconfirm();
			close();
		} catch (e) {
			error = (e as Error).message;
		} finally {
			busy = false;
		}
	}
</script>

<Dialog {title} {onclose}>
	{#snippet children(close)}
		<p>{message}</p>
		<p class="error" role="alert">{error}</p>
		<div class="actions">
			<button type="button" class={danger ? 'danger' : 'primary'} disabled={busy} onclick={() => confirm(close)}>{confirmLabel}</button>
			<button type="button" onclick={close}>Cancel</button>
		</div>
	{/snippet}
</Dialog>

<style>
	.actions {
		display: flex;
		gap: var(--space-2);
		flex-wrap: wrap;
	}
	.error:empty {
		display: none;
	}
</style>
