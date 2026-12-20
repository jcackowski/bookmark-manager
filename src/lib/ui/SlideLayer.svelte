<script lang="ts">
	import type { Snippet } from 'svelte';
	import { getBackStack } from '#lib/ui/back-stack.ts';
	import { swipe } from '#lib/ui/swipe.ts';

	/**
	 * A full-window panel over the page in a one-pane window (the edit pane over the list). It slides in from the right
	 * over the scrim, unless opened from the keyboard or with reduced motion, and slides back out when it closes: on
	 * `close` (which `children` gets), Escape, Back, or a swipe right that follows the finger, showing the page under
	 * it through the lifting scrim. `onclose` runs once it is out.
	 */
	interface Props {
		onclose: () => void;
		children: Snippet<[close: () => void]>;
	}

	let { onclose, children }: Props = $props();

	const back = getBackStack();
	/** How long the slide in or out takes over the whole width, in ms. */
	const SLIDE_MS = 300;

	let panel: HTMLDivElement | undefined = $state();
	let scrim: HTMLDivElement | undefined = $state();
	/** How far a finger has moved the panel to the right, in px; null when no finger is. */
	let pulled = $state<number | null>(null);
	let leaving = false;
	/** Opened from the keyboard: no sliding, in or out. */
	let instant = false;
	/** Takes this layer's Back entry off, when it closes some other way than Back. */
	let takeBackEntry = () => {};

	function moves() {
		return !instant && matchMedia('(prefers-reduced-motion: no-preference)').matches;
	}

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
		if (moves()) await slide(from, 1);
		onclose();
	}
</script>

<!-- The scrim shows only while the panel is moving: it is under the panel the rest of the time. -->
<div class="scrim" bind:this={scrim} style:opacity={pulled === null || !panel ? undefined : 1 - pulled / panel.offsetWidth}></div>
<div
	class="panel"
	bind:this={panel}
	style:translate={pulled === null ? undefined : `${pulled}px 0`}
	{@attach (el) => {
		// Opened from the keyboard (its trigger shows the focus ring), it appears without sliding in.
		instant = !!document.activeElement?.matches(':focus-visible');
		if (instant) {
			el.dataset.instant = '';
			if (scrim) scrim.dataset.instant = '';
		}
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
			if (moves()) await slide(from, 0);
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
