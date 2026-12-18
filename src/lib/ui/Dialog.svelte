<script lang="ts">
	import type { Snippet } from 'svelte';

	/**
	 * A modal dialog, open while it is shown. The browser keeps focus inside it, closes it on Escape and returns
	 * focus to where it was. `children` gets a `close` function; closing in any way calls `onclose`.
	 */
	let { title, onclose, children }: { title: string; onclose: () => void; children: Snippet<[() => void]> } = $props();

	const id = $props.id();
	let dialog: HTMLDialogElement | undefined;

	const close = () => dialog?.close();
</script>

<dialog
	{@attach (d) => {
		dialog = d;
		d.showModal();
	}}
	aria-labelledby="{id}-title"
	{onclose}
>
	<h2 id="{id}-title">{title}</h2>
	{@render children(close)}
</dialog>

<style>
	dialog {
		width: min(28rem, calc(100vw - 2rem));
		padding: var(--space-6);
		border: 1px solid var(--control);
		border-radius: var(--radius);
		background: var(--surface);
		color: var(--text);
	}
	dialog::backdrop {
		background: rgb(10 16 24 / 0.45);
	}
	h2 {
		font-family: var(--font-read);
		font-size: var(--step-2);
		font-weight: 600;
		margin: 0 0 var(--space-4);
	}
</style>
