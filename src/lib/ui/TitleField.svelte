<script lang="ts">
	import Pencil from '@lucide/svelte/icons/pencil';
	import { tick } from 'svelte';

	/**
	 * A bookmark's title at the top of the edit pane: shown as text with a pencil, and edited in place when tapped. Your
	 * own title replaces the page's; while there is one, the page's shows faded under it, with a button to go back to
	 * it. Enter or leaving the box saves, an empty box means the page's title, and Escape puts it back as it was. Nothing
	 * here takes focus on its own, so opening the pane never brings up the on-screen keyboard.
	 */
	interface Props {
		/** Your own title; '' while the page's is used. */
		title: string;
		pageTitle: string;
		url: string;
		/** A new title of your own; '' goes back to the page's. */
		onchange: (title: string) => void;
		/** Shown, faded, while there's no title and no address yet. */
		placeholder?: string;
	}

	let { title, pageTitle, url, onchange, placeholder = '' }: Props = $props();

	let editing = $state(false);
	let draft = $state('');
	/** The edit began from the keyboard (the title had a focus ring), not a tap or click. */
	let byKeyboard = false;
	let button: HTMLButtonElement | undefined = $state();

	const own = $derived(title.trim());
	/** What shows without a title of your own: the page's title, else its address. */
	const original = $derived(pageTitle.trim() || url);
	const shown = $derived(own || original);

	/** Makes the box as tall as its text, borders included. */
	function fit(el: HTMLTextAreaElement) {
		el.style.height = 'auto';
		el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
	}

	function start() {
		byKeyboard = !!button?.matches(':focus-visible');
		draft = own || original;
		editing = true;
	}

	/** Leaves the box; `refocus` puts focus back on the title (Enter, Escape) rather than where it went (a tap away). */
	async function finish(keep: boolean, refocus: boolean) {
		if (!editing) return;
		editing = false;
		if (keep) {
			// Line breaks pasted in become spaces: a title is one line.
			const t = draft.replace(/\s*[\r\n]+\s*/g, ' ').trim();
			const next = t === original ? '' : t;
			if (next !== own) onchange(next);
		}
		if (!refocus) return;
		await tick();
		// Begun with a tap, the soft keyboard's Done shouldn't leave a focus ring behind.
		button?.focus(byKeyboard ? undefined : { focusVisible: false });
	}

	async function useOriginal() {
		onchange('');
		await tick();
		button?.focus();
	}
</script>

<div class="title-field">
	{#if editing}
		<!-- A box that grows with the title, so a long one can be read and edited whole. A title is one line: Enter saves. -->
		<textarea
			class="title-input"
			bind:value={draft}
			aria-label="Title"
			autocomplete="off"
			enterkeyhint="done"
			rows="1"
			{@attach (el) => {
				fit(el);
				el.focus();
				el.select();
			}}
			oninput={(e) => fit(e.currentTarget)}
			onblur={() => void finish(true, false)}
			onkeydown={(e) => {
				if (e.key === 'Enter') {
					e.preventDefault();
					void finish(true, true);
				} else if (e.key === 'Escape') {
					// Only the box closes: the edit pane around it stays open.
					e.preventDefault();
					e.stopPropagation();
					void finish(false, true);
				}
			}}
		></textarea>
	{:else}
		<button type="button" class="title" data-title-button aria-label="Edit title: {shown || placeholder}" bind:this={button} onclick={start}>
			<span class={['text', !shown && 'placeholder']}>{shown || placeholder}</span><Pencil />
		</button>
	{/if}
	{#if own && original}
		<p class="original">{pageTitle.trim() ? "Page's title" : 'Address'}: {original}</p>
		<button type="button" class="use-original" onclick={useOriginal}>{pageTitle.trim() ? "Use the page's title" : 'Use the address'}</button>
	{/if}
</div>

<style>
	.title-field {
		flex: 1;
		min-width: 0;
	}
	.placeholder {
		color: var(--text-2);
	}
	/* Reads as the pane's heading; the pencil says it can be changed. It reaches into the padding so the text lines up
	   with the fields. */
	.title,
	.title-input {
		font-family: var(--font-read);
		font-size: var(--step-2);
		font-weight: 600;
		line-height: 1.3;
	}
	.title {
		justify-content: flex-start;
		align-items: flex-start;
		gap: var(--space-2);
		/* The shading hugs the title; a long one takes the row. */
		width: fit-content;
		max-width: calc(100% + var(--space-2));
		margin-left: calc(-1 * var(--space-2));
		padding: var(--space-2);
		border-color: transparent;
		background: none;
		text-align: start;
	}
	/* Touch screens keep :hover after a tap, so the shading only comes with a real hover. */
	.title:hover {
		background: none;
	}
	@media (hover: hover) {
		.title:hover {
			background: var(--surface-2);
		}
	}
	.text {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.title :global(svg) {
		flex: none;
		/* Centred on the first line, whatever the title's length. */
		margin-top: calc((1.3em - var(--icon)) / 2);
		color: var(--text-2);
	}
	.title-input {
		display: block;
		margin-left: calc(-1 * var(--space-2));
		width: calc(100% + var(--space-2));
		min-height: 0;
		padding: var(--space-2);
		resize: none;
		overflow: hidden;
	}
	.original {
		margin: var(--space-1) 0 0;
		color: var(--text-2);
		font-size: var(--step--1);
		overflow-wrap: anywhere;
	}
	.use-original {
		margin-left: calc(-1 * var(--space-2));
		padding-inline: var(--space-2);
		border-color: transparent;
		background: none;
		color: var(--text-2);
		font-size: var(--step--1);
	}
	/* Touch screens keep :hover after a tap, so the shading only comes with a real hover. */
	.use-original:hover {
		background: none;
	}
	@media (hover: hover) {
		.use-original:hover {
			background: var(--surface-2);
			color: var(--text);
		}
	}
</style>
