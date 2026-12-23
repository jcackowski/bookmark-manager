<script lang="ts">
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import type { Attachment } from 'svelte/attachments';
	import Tip from '#lib/ui/Tip.svelte';

	/**
	 * A bookmark's title: its label and a text box. It shows your own title, else the page's (else its address). While
	 * there's a title of your own, a reset button at the end of the first line goes back to the page's. Enter or leaving
	 * the box saves, an empty box means the page's title, and Escape puts back what was there before typing (a second
	 * Escape reaches the pane). The box grows to fit the whole title; a title is one line, so pasted line breaks become
	 * spaces. It is an editable element rather than a textarea so that its text can wrap around the button: lines below
	 * the button use the box's full width.
	 */
	interface Props {
		id: string;
		/** Your own title; '' while the page's is used. */
		title: string;
		pageTitle: string;
		url: string;
		/** A new title of your own; '' goes back to the page's. */
		onchange: (title: string) => void;
	}

	let { id, title, pageTitle, url, onchange }: Props = $props();

	let box: HTMLDivElement | undefined = $state();
	/** While the box has focus, what's typed in it; otherwise the box follows the bookmark. */
	let draft = $state('');
	let focused = $state(false);

	const own = $derived(title.trim());
	/** What shows without a title of your own: the page's title, else its address. */
	const original = $derived(pageTitle.trim() || url);
	const shown = $derived(own || original);
	const canReset = $derived(!!own && !!original);
	const resetText = $derived(pageTitle.trim() ? "Reset to the page's title" : 'Reset to the address');

	/** The box's text, without the line break browsers keep at the end of an editable element. */
	const textOf = (el: HTMLElement) => el.innerText.replace(/\n$/, '');

	/** Keeps the box's text in step, leaving it (and the caret) alone when it already matches, as it does while typing. */
	const showText: Attachment<HTMLDivElement> = (el) => {
		const text = focused ? draft : shown;
		if (textOf(el) !== text) el.textContent = text;
	};

	/** Saves what's typed, if it changes the title; the box then shows the title as saved. */
	function commit() {
		// Line breaks pasted in become spaces: a title is one line.
		const t = draft.replace(/\s*[\r\n]+\s*/g, ' ').trim();
		const next = t === original ? '' : t;
		if (next !== own) onchange(next);
		draft = next || original;
	}

	function reset(e: MouseEvent) {
		onchange('');
		draft = original;
		// The button goes, so focus moves to the box; not after a tap, which would bring up the on-screen keyboard.
		if ((e as PointerEvent).pointerType !== 'touch') box?.focus();
	}
</script>

<!-- A label's own click only reaches form controls, so it's passed on to the box here. -->
<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_noninteractive_element_interactions -->
<label for={id} id="{id}-label" onclick={() => box?.focus()}>Title</label>
<div class={['title-field', canReset && 'can-reset']}>
	<div
		{id}
		bind:this={box}
		class="title-input"
		data-title-input
		contenteditable="plaintext-only"
		role="textbox"
		tabindex="0"
		aria-labelledby="{id}-label"
		enterkeyhint="done"
		{@attach showText}
		onfocus={() => {
			draft = shown;
			focused = true;
		}}
		oninput={(e) => (draft = textOf(e.currentTarget))}
		onblur={() => {
			commit();
			focused = false;
		}}
		onkeydown={(e) => {
			// Enter and Escape belong to the input method while it's composing.
			if (e.isComposing) return;
			if (e.key === 'Enter') {
				e.preventDefault();
				commit();
			} else if (e.key === 'Escape' && draft !== shown) {
				// Only the typing is undone: the edit pane around it stays open.
				e.preventDefault();
				draft = shown;
			}
		}}
	></div>
	{#if canReset}
		<Tip text={resetText}><button type="button" class="icon-button reset" aria-label={resetText} onclick={reset}><RotateCcw /></button></Tip>
	{/if}
</div>

<style>
	.title-field {
		/* The text's distance from the box's outer edge: one line is as tall as the inputs around it. */
		--inset-block: max(var(--space-1), calc((var(--target) - 1lh) / 2));
		/* The reset button's shown size; WCAG 2.2 AA's smallest target. */
		--reset: 1.5rem;
		position: relative;
		display: flow-root;
		min-width: 0;
	}
	/* Holds the button's place on the first line only, so the lines below run the full width. */
	.title-field.can-reset::before {
		content: '';
		float: right;
		width: calc(var(--reset) + var(--space-2));
		/* A hair short of the second line, so rounding can't make that line wrap around it too. */
		height: calc(1lh - 1px);
		margin: var(--inset-block) var(--space-2) 0 0;
	}
	/* A text box like the others, growing with the title so a long one can be read and edited whole. */
	.title-input {
		min-height: var(--target);
		padding: calc(var(--inset-block) - 1px) var(--space-3);
		border: 1px solid var(--control);
		border-radius: var(--radius);
		background: var(--surface);
		white-space: pre-wrap;
		overflow-wrap: anywhere;
		cursor: text;
	}
	.reset {
		position: absolute;
		top: calc(var(--inset-block) + (1lh - var(--reset)) / 2);
		right: var(--space-2);
		width: var(--reset);
		min-height: 0;
		height: var(--reset);
	}
	/* On touch the target reaches 44px upwards and to the sides, where there's no text of the lines below to cover. */
	@media (pointer: coarse) {
		.reset::after {
			content: '';
			position: absolute;
			/* Measured from inside the button's 1px borders. */
			inset: calc(var(--reset) - var(--target) - 1px) calc(-1 * var(--space-2) - 1px) -1px calc(var(--reset) + var(--space-2) - var(--target) - 1px);
		}
	}
</style>
