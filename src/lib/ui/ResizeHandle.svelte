<script lang="ts">
	import Tip from '#lib/ui/Tip.svelte';
	import { menuTrigger } from '#lib/ui/menu-trigger.ts';
	import type { Anchor } from '#lib/ui/place.ts';

	/**
	 * A handle on a pane's edge that changes its width (the WAI-ARIA window splitter): drag it, or focus it and use
	 * Left and Right (Shift for bigger steps), Home and End. `edge` is the side of the pane it sits on: on the right
	 * (`end`, the folders) moving it right widens the pane; on the left (`start`, the edit pane) moving it left does. Double-click puts the default back. Right-click, a
	 * long press or Shift+F10 opens `onmenu`, with set widths for anyone who can't drag. `onpreview` gets each width
	 * while dragging and `onchange` the one to keep.
	 */
	let {
		label,
		controls,
		edge = 'end',
		value,
		min,
		max,
		onpreview,
		onchange,
		onreset,
		onmenu
	}: {
		label: string;
		/** The id of the pane it sizes. */
		controls: string;
		edge?: 'start' | 'end';
		value: number;
		min: number;
		max: number;
		onpreview: (width: number) => void;
		onchange: (width: number) => void;
		onreset: () => void;
		onmenu: (at: Anchor, trigger: HTMLElement, keyboard: boolean) => void;
	} = $props();

	const STEP = 16;
	const BIG_STEP = 64;
	/** Which way the pane grows as the handle moves right. */
	const grow = $derived(edge === 'end' ? 1 : -1);
	let drag = $state<{ pointer: number; startX: number; startWidth: number } | null>(null);

	/** While dragging, the whole page shows the resize cursor and nothing gets selected. */
	function setDrag(next: typeof drag) {
		drag = next;
		document.body.classList.toggle('resizing', next !== null);
	}

	function onpointerdown(e: PointerEvent & { currentTarget: HTMLElement }) {
		if (e.button !== 0) return;
		e.preventDefault();
		e.currentTarget.setPointerCapture(e.pointerId);
		// Focused, so Escape can cancel the drag.
		e.currentTarget.focus({ preventScroll: true });
		setDrag({ pointer: e.pointerId, startX: e.clientX, startWidth: value });
	}

	function onpointermove(e: PointerEvent) {
		if (drag?.pointer !== e.pointerId) return;
		onpreview(drag.startWidth + grow * (e.clientX - drag.startX));
	}

	function onpointerup(e: PointerEvent) {
		if (drag?.pointer !== e.pointerId) return;
		setDrag(null);
		onchange(value);
	}

	function onkeydown(e: KeyboardEvent) {
		const step = e.shiftKey ? BIG_STEP : STEP;
		let next: number;
		switch (e.key) {
			case 'ArrowLeft':
				next = value - grow * step;
				break;
			case 'ArrowRight':
				next = value + grow * step;
				break;
			case 'Home':
				next = min;
				break;
			case 'End':
				next = max;
				break;
			case 'Escape':
				// Escape during a drag puts the width back where the drag started.
				if (!drag) return;
				onchange(drag.startWidth);
				setDrag(null);
				e.preventDefault();
				return;
			default:
				return;
		}
		e.preventDefault();
		onchange(next);
	}
</script>

<Tip text="Drag to resize, or right-click for set widths. Double-click to reset." side={edge === 'end' ? 'right' : 'left'}>
<!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
<div
	class={['handle', drag && 'dragging']}
	role="separator"
	aria-label={label}
	aria-controls={controls}
	aria-orientation="vertical"
	aria-valuenow={value}
	aria-valuemin={min}
	aria-valuemax={max}
	tabindex="0"
	aria-keyshortcuts="Shift+F10"
	{onpointerdown}
	{onpointermove}
	{onpointerup}
	onpointercancel={onpointerup}
	ondblclick={onreset}
	{onkeydown}
	{@attach menuTrigger((at, keyboard, el) => onmenu(at, el, keyboard))}
></div>
</Tip>

<style>
	/* From the pane border rightwards, so it stays clear of the scrollbar of the pane on its left. */
	.handle {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 12px;
		margin-left: -1px;
		cursor: col-resize;
		touch-action: none;
		/* Over the list's sticky toolbar. */
		z-index: 3;
		outline-offset: -2px;
	}
	/* A 2px line over the pane border while the handle is hovered, focused or dragged. */
	.handle::after {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: 0;
		width: 2px;
		background: transparent;
		transition: background-color 150ms ease;
	}
	.handle:hover::after {
		background: var(--control);
	}
	.handle:focus-visible::after,
	.dragging::after {
		background: var(--focus);
	}
	/* Touch: wider, and centred on the border. */
	@media (pointer: coarse) {
		.handle {
			width: 24px;
			margin-left: -12px;
		}
		.handle::after {
			left: 11px;
		}
	}
	:global(body.resizing) {
		cursor: col-resize;
		user-select: none;
	}
</style>
