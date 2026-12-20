import type { Attachment } from 'svelte/attachments';

/** How far a finger moves before the swipe is judged sideways (a swipe) or up and down (a scroll). */
export const AXIS_LOCK_PX = 10;
/** How much of the width a slow swipe must cover to go through. */
export const COMMIT_FRACTION = 0.4;
/** A flick at least this fast goes through however short it is, in px per ms. */
export const FLICK_SPEED = 0.11;
/** How far back the release speed is measured over, in ms. */
const SPEED_WINDOW_MS = 100;

export type SwipeDirection = 'left' | 'right';

/** Whether a move of (dx, dy) is a swipe, a scroll, or too short to tell yet. */
export function lockAxis(dx: number, dy: number): 'swipe' | 'scroll' | null {
	if (Math.hypot(dx, dy) < AXIS_LOCK_PX) return null;
	return Math.abs(dx) > Math.abs(dy) ? 'swipe' : 'scroll';
}

/**
 * How far the finger has gone in the swipe's direction, in px. Movement the other way comes back negative and damped,
 * so a panel pulled past its resting place slows down rather than stopping dead.
 */
export function swipeDistance(dx: number, direction: SwipeDirection): number {
	const d = direction === 'right' ? dx : -dx;
	return d >= 0 ? d : -4 * Math.sqrt(-d);
}

/**
 * Whether a swipe that ended at `distance`, moving at `speed` (px per ms, in its direction), goes through. A flick back
 * the other way calls it off, however far it had gone.
 */
export function swipeCommits(distance: number, width: number, speed: number): boolean {
	if (speed <= -FLICK_SPEED) return false;
	return distance >= width * COMMIT_FRACTION || (distance > 0 && speed >= FLICK_SPEED);
}

export interface SwipeOptions {
	direction: SwipeDirection;
	/** The width the commit fraction is measured against: the panel that moves. Defaults to the element's width. */
	width?: () => number;
	/** Checked as each touch starts; false leaves the touch alone. */
	enabled?: () => boolean;
	/** The swipe has started (the finger moved sideways). */
	onstart?: () => void;
	/** The finger moved: the distance from `swipeDistance`. */
	onmove: (distance: number) => void;
	/** The finger lifted or the touch was cancelled: whether the swipe goes through. */
	onend: (commit: boolean) => void;
}

/**
 * Touch swipes in one direction on an element. Only touch counts: a mouse or pen never swipes (the extension's side
 * panel is narrow but used with a mouse). Up-and-down movement is left to the browser's scrolling (`touch-action`), as
 * are pinch zoom and touches that start in a text field, a drag grip, or a dialog opened inside the element (a swipe
 * belongs to the topmost layer). After a swipe, the click its lift makes is swallowed.
 */
export function swipe(options: () => SwipeOptions): Attachment<HTMLElement> {
	return (el) => {
		el.style.touchAction = 'pan-y pinch-zoom';

		const onpointerdown = (e: PointerEvent) => {
			const o = options();
			if (e.pointerType !== 'touch' || !e.isPrimary || o.enabled?.() === false) return;
			const t = e.target as Element;
			if (t.closest('input, textarea, select, [contenteditable], [data-drag-handle]')) return;
			if (t.closest('dialog') !== el.closest('dialog')) return;

			const id = e.pointerId;
			const x0 = e.clientX;
			const y0 = e.clientY;
			let swiping = false;
			let distance = 0;
			/** Recent positions, for the speed at release. */
			let samples: { x: number; at: number }[] = [{ x: x0, at: e.timeStamp }];

			const move = (m: PointerEvent) => {
				if (m.pointerId !== id) return;
				if (!swiping) {
					const axis = lockAxis(m.clientX - x0, m.clientY - y0);
					if (axis === null) return;
					if (axis === 'scroll') return stop();
					swiping = true;
					el.setPointerCapture(id);
					o.onstart?.();
				}
				samples.push({ x: m.clientX, at: m.timeStamp });
				samples = samples.filter((s) => m.timeStamp - s.at <= SPEED_WINDOW_MS);
				distance = swipeDistance(m.clientX - x0, o.direction);
				o.onmove(distance);
			};
			const up = (u: PointerEvent) => {
				if (u.pointerId !== id) return;
				stop();
				if (!swiping) return;
				if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
				const first = samples[0] ?? { x: u.clientX, at: u.timeStamp };
				const elapsed = u.timeStamp - first.at;
				const speed = elapsed > 0 ? swipeDistance(u.clientX - first.x, o.direction) / elapsed : 0;
				const commit = u.type === 'pointerup' && swipeCommits(distance, o.width?.() ?? el.offsetWidth, speed);
				// The lift's click would open a row or press a button under the finger: swallow it.
				const swallow = (c: MouseEvent) => {
					c.stopPropagation();
					c.preventDefault();
				};
				window.addEventListener('click', swallow, { capture: true, once: true });
				setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
				o.onend(commit);
			};
			const stop = () => {
				window.removeEventListener('pointermove', move);
				window.removeEventListener('pointerup', up);
				window.removeEventListener('pointercancel', up);
			};

			window.addEventListener('pointermove', move);
			window.addEventListener('pointerup', up);
			window.addEventListener('pointercancel', up);
		};

		el.addEventListener('pointerdown', onpointerdown);
		return () => {
			el.removeEventListener('pointerdown', onpointerdown);
			el.style.touchAction = '';
		};
	};
}
