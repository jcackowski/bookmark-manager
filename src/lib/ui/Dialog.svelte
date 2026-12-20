<script lang="ts">
	import X from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';
	import Tip from '#lib/ui/Tip.svelte';

	/**
	 * A modal dialog, open while it is shown. The browser keeps focus inside it, closes it on Escape and returns
	 * focus to where it was. `children` gets a `close` function; closing in any way calls `onclose`. A `large` dialog is
	 * wider, and in narrow windows fills the window, sliding in from the right and back out unless opened from the
	 * keyboard; its content fills it as a flex column. `closeButton` puts a close × beside the title.
	 */
	interface Props {
		title: string;
		large?: boolean;
		closeButton?: boolean;
		onclose: () => void;
		children: Snippet<[() => void]>;
	}

	let { title, large = false, closeButton = false, onclose, children }: Props = $props();

	const id = $props.id();
	let dialog: HTMLDialogElement | undefined;

	let leaving = false;

	/** Whether this dialog slides: large, in a narrow window, not opened from the keyboard, motion not reduced. */
	function slides(d: HTMLDialogElement) {
		return large && !('instant' in d.dataset) && matchMedia('(max-width: 679px) and (prefers-reduced-motion: no-preference)').matches;
	}

	/** Closes the dialog, sliding it out first when it slid in. */
	function close() {
		const d = dialog;
		if (!d || leaving) return;
		if (!slides(d)) return d.close();
		leaving = true;
		// Nothing in it can be chosen again while it leaves.
		d.inert = true;
		const easing = getComputedStyle(d).getPropertyValue('--ease-drawer').trim() || 'ease-out';
		d.animate([{ translate: '0 0' }, { translate: '100% 0' }], { duration: 300, easing }).finished.then(
			() => d.close(),
			() => d.close()
		);
	}
</script>

<dialog
	{@attach (d) => {
		dialog = d;
		// Opened from the keyboard (its trigger shows the focus ring), it appears without sliding in.
		if (document.activeElement?.matches(':focus-visible')) d.dataset.instant = '';
		d.showModal();
	}}
	class={{ large }}
	aria-labelledby="{id}-title"
	oncancel={(e) => {
		// Escape slides a sliding dialog out rather than closing it at once.
		if (!slides(e.currentTarget)) return;
		e.preventDefault();
		close();
	}}
	{onclose}
>
	{#if closeButton}
		<div class="head">
			<h2 id="{id}-title">{title}</h2>
			<Tip text="Close"><button type="button" class="icon-button" aria-label="Close" onclick={close}><X /></button></Tip>
		</div>
	{:else}
		<h2 id="{id}-title">{title}</h2>
	{/if}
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
	dialog.large {
		width: min(32rem, calc(100vw - 2rem));
	}
	/* Narrow (phones, the side panel): a large dialog is a full-window panel, so a long list gets all the room. */
	@media (max-width: 679px) {
		dialog.large {
			width: 100%;
			max-width: none;
			height: 100dvh;
			max-height: none;
			margin: 0;
			padding: var(--space-4) var(--space-3);
			border: none;
			border-radius: 0;
		}
		dialog.large[open] {
			display: flex;
			flex-direction: column;
			animation: slide-in 300ms var(--ease-drawer);
		}
		dialog.large:global([data-instant]) {
			animation: none;
		}
	}
	@keyframes slide-in {
		from {
			translate: 100% 0;
		}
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
	/* The title with the close × at the end; the button reaches into the padding so its icon lines up with the edge. */
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		margin: 0 0 var(--space-4);
	}
	.head h2 {
		flex: 1;
		min-width: 0;
		margin: 0;
	}
	.head button {
		margin-block: calc(-1 * var(--space-2));
		margin-right: calc(-1 * var(--space-2));
	}
</style>
