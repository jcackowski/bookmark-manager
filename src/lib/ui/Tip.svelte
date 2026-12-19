<script lang="ts">
	import type { Snippet } from 'svelte';
	import type { Attachment } from 'svelte/attachments';

	/**
	 * A tooltip for an icon-only control. It shows while a mouse or pen is over the control or the tooltip, and on
	 * keyboard focus; Escape hides it. A touch tap doesn't show it: the control acts at once. It is hidden from screen
	 * readers, so the control must carry the same words as its accessible name.
	 */
	interface Props {
		/** The tooltip's words. */
		text: string;
		/** Beside the control rather than above it: for tall controls such as the panes' resize handles. */
		side?: 'above' | 'right' | 'left';
		children: Snippet;
	}

	let { text, side = 'above', children }: Props = $props();

	let show = $state(false);
	/** Where the tooltip sits in the window, once measured, and which side of the control it ended up on. */
	let at = $state<{ left: number; top: number; flip: 'below' | null } | null>(null);
	/** The pointer's height, for a tooltip beside a tall control. */
	let pointerY = 0;

	/**
	 * Places the tooltip, once drawn, by its control and inside the window: above it, or below when there's no room
	 * above (a control at the top of the window), never over it. It is fixed to the window, so it neither widens the
	 * page nor is cut off by a scrolling pane.
	 */
	const place: Attachment<HTMLElement> = (tip) => {
		const anchor = (tip.parentElement?.firstElementChild ?? tip).getBoundingClientRect();
		const width = tip.offsetWidth;
		const height = tip.offsetHeight;
		const room = document.documentElement.clientWidth;
		const fit = (left: number) => Math.max(8, Math.min(left, room - 8 - width));
		if (side !== 'above') {
			const top = Math.max(8, (pointerY || anchor.top + anchor.height / 2) - height / 2);
			at = { left: fit(side === 'right' ? anchor.right + 6 : anchor.left - 6 - width), top, flip: null };
		} else {
			const above = anchor.top - height - 6;
			const left = fit(anchor.left + anchor.width / 2 - width / 2);
			at = above >= 8 ? { left, top: above, flip: null } : { left, top: anchor.bottom + 6, flip: 'below' };
		}
		return () => (at = null);
	};

	function onpointerenter(e: PointerEvent) {
		if (e.pointerType === 'touch') return;
		pointerY = e.clientY;
		show = true;
	}
</script>

<svelte:window onkeydown={(e) => e.key === 'Escape' && show && (show = false)} />

<span
	class="wrap"
	role="presentation"
	{onpointerenter}
	onpointerleave={() => (show = false)}
	onpointerdown={() => (show = false)}
	onfocusin={(e) => (show = (e.target as HTMLElement).matches(':focus-visible'))}
	onfocusout={() => (show = false)}
>
	{@render children()}
	{#if show}
		<span class={['tip', at?.flip ?? side, { placed: at }]} aria-hidden="true" style:left={at ? `${at.left}px` : undefined} style:top={at ? `${at.top}px` : undefined} {@attach place}>{text}</span>
	{/if}
</span>

<style>
	/* The wrapper draws no box: the control lays out as if it weren't there, and hiding the control hides it all. */
	.wrap {
		display: contents;
	}
	/* Measured first at the window's corner, unseen, then moved into place. */
	.tip {
		position: fixed;
		left: 0;
		top: 0;
		z-index: 60;
		visibility: hidden;
		padding: var(--space-1) var(--space-2);
		font-family: var(--font);
		font-size: var(--step--1);
		font-weight: 500;
		line-height: 1.3;
		white-space: nowrap;
		color: var(--surface);
		background: var(--text);
		border-radius: var(--radius);
		pointer-events: auto;
	}
	.tip.placed {
		visibility: visible;
	}
	/* Bridges the gap to the control so the pointer can move onto the tooltip without it closing. */
	.tip::after {
		content: '';
		position: absolute;
	}
	.tip.above::after {
		left: 0;
		right: 0;
		top: 100%;
		height: 6px;
	}
	.tip.below::after {
		left: 0;
		right: 0;
		bottom: 100%;
		height: 6px;
	}
	.tip.right::after {
		top: 0;
		bottom: 0;
		right: 100%;
		width: 6px;
	}
	.tip.left::after {
		top: 0;
		bottom: 0;
		left: 100%;
		width: 6px;
	}
</style>
