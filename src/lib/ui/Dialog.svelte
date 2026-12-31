<script lang="ts" module>
	/** Whether the window is so narrow that a large dialog fills it. */
	export const isNarrowWindow = () => matchMedia('(max-width: 679px)').matches;
</script>

<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import X from '@lucide/svelte/icons/x';
	import type { Snippet } from 'svelte';
	import { getBackStack } from '#lib/ui/back-stack.ts';
	import { swipe } from '#lib/ui/swipe.ts';
	import Tip from '#lib/ui/Tip.svelte';

	/**
	 * A modal dialog, open while it is shown. The browser keeps focus inside it, closes it on Escape and returns
	 * focus to where it was. `children` gets a `close` function; closing in any way calls `onclose`. A `large` dialog is
	 * wider, and in narrow windows fills the window, sliding in from the right and back out unless opened from the
	 * keyboard; there a swipe right moves it with the finger and closes it, and Back closes it. With `panel`, a large
	 * dialog slides and swipes the same way in wider windows, as a panel down the right edge, `--panel-width` wide (the
	 * edit pane sets it to its own width, so the panel covers it). A large dialog scrolls
	 * as a whole under a header that stays put: the title and `top`, such as a filter box. `closeButton` puts a close
	 * × beside the title, and `icon` a decorative picture before it; a panel filling a narrow window
	 * has a ← Back at the start of its title row in place of ×, since it slid in like a screen of its own. A large dialog
	 * that doesn't fill the window also closes on a click outside it. Inside a large dialog, `--dialog-top` is the header's
	 * height, for anything that sticks under it. Opened by touch, no text box takes focus (so the on-screen keyboard stays down): the element
	 * marked `data-touch-focus` does, else the title, and closing gives focus back without a focus ring.
	 */
	interface Props {
		title: string;
		large?: boolean;
		closeButton?: boolean;
		/** A panel down the right edge in wide windows, with ← Back in place of × in narrow ones; needs `large` and `closeButton`. */
		panel?: boolean;
		/** A decorative picture before the title; needs `closeButton`. */
		icon?: Snippet;
		/** Shown under the title, in the header that stays put while a large dialog scrolls. */
		top?: Snippet;
		onclose: () => void;
		children: Snippet<[() => void]>;
	}

	let { title, large = false, closeButton = false, panel = false, icon, top, onclose, children }: Props = $props();

	const id = $props.id();
	let dialog: HTMLDialogElement | undefined = $state();
	/** The header's height, kept clear when focus scrolls a row into view (WCAG 2.4.11). */
	let headerHeight = $state(0);

	const back = getBackStack();
	/** How long the slide in or out takes over the whole width, in ms. */
	const SLIDE_MS = 300;

	let leaving = false;
	/** How far a finger has moved the dialog to the right, in px; null when no finger is. */
	let pulled = $state<number | null>(null);
	/** Takes this dialog's Back entry off, when it closes some other way than Back. */
	let takeBackEntry = () => {};
	/** Opened by a tap, not the keyboard or a mouse; and what had focus then. */
	let touchOpened = false;
	let opener: HTMLElement | null = null;

	/** A press began outside the dialog, on its backdrop; a click outside closes a large dialog only when it did. */
	let pressedOutside = false;

	/** Whether a pointer event is on the backdrop: the dialog's own box doesn't cover it. */
	function outside(e: MouseEvent) {
		const d = e.currentTarget as HTMLDialogElement;
		if (e.target !== d) return false;
		const r = d.getBoundingClientRect();
		return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
	}

	/** Whether this dialog fills a narrow window: large, below 680px. */
	function fillsWindow() {
		return large && isNarrowWindow();
	}

	/** Whether this dialog slides: a panel or filling a narrow window, not opened from the keyboard, motion not reduced. */
	function slides(d: HTMLDialogElement) {
		return (panel || fillsWindow()) && !('instant' in d.dataset) && matchMedia('(prefers-reduced-motion: no-preference)').matches;
	}

	/** Slides the dialog and its backdrop from `from` to `to` (0 to 1 of its width), over the share of the slide left. */
	function slide(d: HTMLDialogElement, from: number, to: number) {
		const options: KeyframeAnimationOptions = {
			duration: Math.max(100, SLIDE_MS * Math.abs(to - from)),
			easing: getComputedStyle(d).getPropertyValue('--ease-drawer').trim() || 'ease-out',
			// Sliding out, it stays out until it closes; sliding back, it leaves the dialog to a finger's next pull.
			fill: to === 1 ? 'forwards' : 'none'
		};
		d.animate([{ opacity: 1 - from }, { opacity: 1 - to }], { ...options, pseudoElement: '::backdrop' });
		return d.animate([{ translate: `${from * 100}% 0` }, { translate: `${to * 100}% 0` }], options).finished.catch(() => {});
	}

	/** Closes the dialog, sliding it out first when it slid in. */
	function close() {
		const d = dialog;
		if (!d || leaving) return;
		const from = pulled === null ? 0 : pulled / d.offsetWidth;
		pulled = null;
		if (!slides(d)) return d.close();
		leaving = true;
		// Nothing in it can be chosen again while it leaves.
		d.inert = true;
		void slide(d, from, 1).then(() => d.close());
	}
</script>

<dialog
	{@attach (d) => {
		dialog = d;
		// Opened from the keyboard (its trigger shows the focus ring), it appears without sliding in.
		const keyboard = !!document.activeElement?.matches(':focus-visible');
		if (keyboard) d.dataset.instant = '';
		touchOpened = !keyboard && matchMedia('(pointer: coarse)').matches;
		opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
		if (touchOpened) {
			// The browser focuses what has autofocus as the dialog opens: move it off any text box.
			for (const el of d.querySelectorAll('[autofocus]')) el.removeAttribute('autofocus');
			(d.querySelector('[data-touch-focus]') ?? d.querySelector(`#${CSS.escape(id)}-title`))?.setAttribute('autofocus', '');
		}
		d.showModal();
		if (fillsWindow()) takeBackEntry = back.open(close);
		return () => takeBackEntry();
	}}
	{@attach swipe(() => ({
		direction: 'right',
		enabled: () => (panel || fillsWindow()) && !leaving,
		onmove: (x) => (pulled = Math.max(0, x)),
		onend: (commit) => {
			if (!dialog) return;
			if (commit) return close();
			const from = pulled === null ? 0 : pulled / dialog.offsetWidth;
			pulled = null;
			if (slides(dialog)) void slide(dialog, from, 0);
		}
	}))}
	class={{ large, panel }}
	style:scroll-padding-top={large ? `${headerHeight}px` : undefined}
	style:--dialog-top={large ? `${headerHeight}px` : undefined}
	style:translate={pulled === null ? undefined : `${pulled}px 0`}
	style:--backdrop-opacity={pulled === null || !dialog ? undefined : 1 - pulled / dialog.offsetWidth}
	aria-labelledby="{id}-title"
	onpointerdown={(e) => (pressedOutside = large && !fillsWindow() && outside(e))}
	onclick={(e) => {
		// A press that began inside (selecting text, say) and let go outside doesn't close it.
		if (pressedOutside && outside(e)) close();
		pressedOutside = false;
	}}
	oncancel={(e) => {
		// Escape slides a sliding dialog out rather than closing it at once.
		if (!slides(e.currentTarget)) return;
		e.preventDefault();
		close();
	}}
	onclose={() => {
		takeBackEntry();
		// The browser puts focus back where it was, ringed if the soft keyboard was used: after a tap, put it back plainly.
		if (touchOpened && opener?.isConnected && document.activeElement === opener) {
			opener.blur();
			opener.focus({ focusVisible: false });
		}
		onclose();
	}}
>
	<div class="top" bind:offsetHeight={headerHeight}>
		{#if closeButton}
			<div class="head">
				{#if panel}
					<Tip text="Back"><button type="button" class="icon-button back" aria-label="Back" onclick={close}><ArrowLeft /></button></Tip>
				{/if}
				{@render icon?.()}
				<h2 id="{id}-title" tabindex="-1">{title}</h2>
				<Tip text="Close"><button type="button" class={['icon-button', 'close', panel && 'has-back']} aria-label="Close" onclick={close}><X /></button></Tip>
			</div>
		{:else}
			<h2 id="{id}-title" tabindex="-1">{title}</h2>
		{/if}
		{@render top?.()}
	</div>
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
	/* A large dialog is the one scroller, with its padding at the top moved into the header so rows scroll under it. */
	dialog.large {
		width: min(32rem, calc(100vw - 2rem));
		max-height: min(48rem, calc(100dvh - 2rem));
		overflow-y: auto;
		overscroll-behavior: contain;
		padding-top: 0;
	}
	dialog.large .top {
		position: sticky;
		top: 0;
		z-index: 1;
		margin-inline: calc(-1 * var(--space-6));
		padding: var(--space-6) var(--space-6) var(--space-2);
		background: var(--surface);
	}
	/* The scrollbar's room is kept while the list fits, so opening folders doesn't shift the rows sideways. */
	dialog.panel {
		scrollbar-gutter: stable;
	}
	@media (min-width: 680px) {
		dialog.panel {
			width: min(var(--panel-width, 27.5rem), 100vw);
			max-width: none;
			height: 100dvh;
			max-height: none;
			margin: 0 0 0 auto;
			padding: 0 var(--space-4) var(--space-4);
			border-width: 0 0 0 1px;
			border-radius: 0;
		}
		dialog.panel .top {
			margin-inline: calc(-1 * var(--space-4));
			padding: var(--space-4) var(--space-4) var(--space-2);
		}
		dialog.panel[open] {
			animation: slide-in 300ms var(--ease-drawer);
		}
		dialog.panel[open]::backdrop {
			animation: fade-in 300ms var(--ease-drawer);
		}
		dialog.panel:global([data-instant]),
		dialog.panel:global([data-instant])::backdrop {
			animation: none;
		}
	}
	/* Narrow (phones, the side panel): a large dialog is a full-window panel, so a long list gets all the room. */
	@media (max-width: 679px) {
		dialog.large {
			width: 100%;
			max-width: none;
			height: 100dvh;
			max-height: none;
			margin: 0;
			padding: 0 var(--space-3) var(--space-4);
			border: none;
			border-radius: 0;
		}
		dialog.large .top {
			margin-inline: calc(-1 * var(--space-3));
			padding: var(--space-4) var(--space-3) var(--space-2);
		}
		dialog.large[open] {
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
	@keyframes fade-in {
		from {
			opacity: 0;
		}
	}
	/* Inherits from the dialog (Chrome 122, Safari 17.4), so a swipe can lift it as the dialog moves. */
	dialog::backdrop {
		background: var(--scrim);
		opacity: var(--backdrop-opacity, 1);
	}
	h2 {
		font-size: var(--step-2);
		font-weight: 700;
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
	}
	.head .close {
		margin-right: calc(-1 * var(--space-2));
	}
	.head .back {
		margin-left: calc(-1 * var(--space-2));
	}
	/* Back only where a panel fills the window; there it takes ×'s place. */
	.back {
		display: none;
	}
	@media (max-width: 679px) {
		dialog.large .back {
			display: inline-flex;
		}
		dialog.large .close.has-back {
			display: none;
		}
	}
</style>
