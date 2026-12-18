<script lang="ts">
	/**
	 * A handle on a pane's right edge that changes its width (the WAI-ARIA window splitter): drag it, or focus it and
	 * use Left and Right (Shift for bigger steps), Home and End. Double-click puts the default back. `onpreview` gets
	 * each width while dragging and `onchange` the one to keep.
	 */
	let {
		label,
		controls,
		value,
		min,
		max,
		onpreview,
		onchange,
		onreset
	}: {
		label: string;
		/** The id of the pane it sizes. */
		controls: string;
		value: number;
		min: number;
		max: number;
		onpreview: (width: number) => void;
		onchange: (width: number) => void;
		onreset: () => void;
	} = $props();

	const STEP = 16;
	const BIG_STEP = 64;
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
		onpreview(drag.startWidth + e.clientX - drag.startX);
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
				next = value - step;
				break;
			case 'ArrowRight':
				next = value + step;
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
	title="Drag to resize. Double-click to reset."
	{onpointerdown}
	{onpointermove}
	{onpointerup}
	onpointercancel={onpointerup}
	ondblclick={onreset}
	{onkeydown}
></div>

<style>
	.handle {
		position: absolute;
		top: 0;
		bottom: 0;
		width: 12px;
		margin-left: -6px;
		cursor: col-resize;
		touch-action: none;
		z-index: 1;
		outline-offset: -2px;
	}
	/* A 2px line over the pane border while the handle is hovered, focused or dragged. */
	.handle::after {
		content: '';
		position: absolute;
		top: 0;
		bottom: 0;
		left: 5px;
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
