<script lang="ts">
	import type { Snippet } from 'svelte';
	import { getBackStack } from '#lib/ui/back-stack.ts';
	import { swipe } from '#lib/ui/swipe.ts';

	/**
	 * A full-window panel over the page in a one-pane window (the edit pane over the list). It slides in from the right
	 * over the scrim, and slides back out when it closes: on `close` (which `children` gets), Escape, Back, or a swipe
	 * right that follows the finger, showing the page under it through the lifting scrim. With reduced motion it fades
	 * in and out instead; opened from the keyboard it comes and goes at once. `onclose` runs once it is out. While it's
	 * open the window doesn't scroll, so the page under it stays put.
	 */
	interface Props {
		/** Where the layer starts from the window's top, in px: under the side panel's tab bar. */
		top?: number;
		/** Whether to stop the window scrolling: false while the layer is out of view (another tab is open). */
		lockScroll?: boolean;
		onclose: () => void;
		children: Snippet<[close: () => void]>;
	}

	let { top = 0, lockScroll = true, onclose, children }: Props = $props();

	const back = getBackStack();
	/** How long the slide in or out takes over the whole width, in ms. */
	const SLIDE_MS = 300;
	/** How long the fade in or out takes with reduced motion, in ms. */
	const FADE_MS = 200;

	let panel: HTMLDivElement | undefined = $state();
	let scrim: HTMLDivElement | undefined = $state();
	/** How far a finger has moved the panel to the right, in px; null when no finger is. */
	let pulled = $state<number | null>(null);
	let leaving = false;
	/** Opened from the keyboard: no motion, in or out. */
	let instant = false;
	/** Takes this layer's Back entry off, when it closes some other way than Back. */
	let takeBackEntry = () => {};

	/** How it comes and goes: sliding, fading (reduced motion), or at once (opened from the keyboard). */
	function motion(): 'slide' | 'fade' | 'none' {
		if (instant) return 'none';
		return matchMedia('(prefers-reduced-motion: reduce)').matches ? 'fade' : 'slide';
	}

	/** Fades the panel and scrim in or out. */
	function fade(to: 0 | 1) {
		if (!panel || !scrim) return Promise.resolve();
		const options: KeyframeAnimationOptions = { duration: FADE_MS, easing: 'ease', fill: to === 0 ? 'forwards' : 'none' };
		const a = panel.animate([{ opacity: 1 - to }, { opacity: to }], options);
		scrim.animate([{ opacity: 1 - to }, { opacity: to }], options);
		return a.finished.catch(() => {});
	}

	// The window stays put under the layer. If its scrollbar's room goes too, padding takes its place so nothing under moves.
	$effect(() => {
		if (!lockScroll) return;
		const root = document.documentElement;
		const before = root.clientWidth;
		root.style.overflow = 'hidden';
		const bar = root.clientWidth - before;
		if (bar > 0) root.style.paddingRight = `${bar}px`;
		return () => {
			root.style.overflow = '';
			root.style.paddingRight = '';
		};
	});

	function easing() {
		return panel ? getComputedStyle(panel).getPropertyValue('--ease-drawer').trim() || 'ease-out' : 'ease-out';
	}

	/** Slides the panel from where it is to `to` (0 to 1 of its width), the scrim to match, over the share of the slide left. */
	function slide(from: number, to: number) {
		if (!panel || !scrim) return Promise.resolve();
		// Sliding out, it stays out until it is gone; sliding back, it leaves the panel to a finger's next pull.
		const options: KeyframeAnimationOptions = { duration: Math.max(100, SLIDE_MS * Math.abs(to - from)), easing: easing(), fill: to === 1 ? 'forwards' : 'none' };
		const a = panel.animate([{ translate: `${from * 100}% 0` }, { translate: `${to * 100}% 0` }], options);
		scrim.animate([{ opacity: 1 - from }, { opacity: 1 - to }], options);
		return a.finished.catch(() => {});
	}

	/** Slides out, then closes. */
	async function close() {
		if (leaving || !panel) return;
		leaving = true;
		// Nothing in it can be used again while it leaves.
		panel.inert = true;
		takeBackEntry();
		const from = pulled === null ? 0 : pulled / panel.offsetWidth;
		pulled = null;
		const m = motion();
		if (m === 'slide') await slide(from, 1);
		else if (m === 'fade') await fade(0);
		onclose();
	}
</script>

<!-- The scrim shows only while the panel is moving: it is under the panel the rest of the time. -->
<div class="scrim" bind:this={scrim} style:top="{top}px" style:opacity={pulled === null || !panel ? undefined : 1 - pulled / panel.offsetWidth}></div>
<div
	class="panel"
	bind:this={panel}
	style:top="{top}px"
	style:translate={pulled === null ? undefined : `${pulled}px 0`}
	{@attach (el) => {
		// Opened from the keyboard (its trigger shows the focus ring), it appears without sliding in.
		instant = !!document.activeElement?.matches(':focus-visible');
		if (instant) {
			el.dataset.instant = '';
			if (scrim) scrim.dataset.instant = '';
		} else if (motion() === 'fade') void fade(1);
		takeBackEntry = back.open(() => void close());
		return () => takeBackEntry();
	}}
	{@attach swipe(() => ({
		direction: 'right',
		enabled: () => !leaving,
		onstart: () => {
			// A swipe during the slide in takes over from it.
			for (const a of panel?.getAnimations() ?? []) a.finish();
		},
		onmove: (d) => (pulled = Math.max(0, d)),
		onend: async (commit) => {
			if (commit) return close();
			const from = pulled === null || !panel ? 0 : pulled / panel.offsetWidth;
			pulled = null;
			if (motion() === 'slide') await slide(from, 0);
		}
	}))}
	onkeydown={(e) => {
		// A dialog opened from the panel (the folder chooser) handles its own Escape.
		if (e.key !== 'Escape' || e.defaultPrevented || (e.target as Element).closest('dialog')) return;
		e.preventDefault();
		void close();
	}}
	role="presentation"
>
	{@render children(close)}
</div>

<style>
	.scrim {
		position: fixed;
		inset: 0;
		z-index: 6;
		background: var(--scrim);
		animation: fade-in 300ms var(--ease-drawer);
	}
	.panel {
		position: fixed;
		inset: 0;
		z-index: 7;
		overflow-y: auto;
		overscroll-behavior: contain;
		background: var(--surface);
		/* Shows only on the edge a swipe pulls into view, as the drawer's does. */
		box-shadow: var(--shadow-float);
		animation: slide-in 300ms var(--ease-drawer);
	}
	.scrim:global([data-instant]),
	.panel:global([data-instant]) {
		animation: none;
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
</style>
