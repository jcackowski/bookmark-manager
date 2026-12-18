/**
 * Where a floating menu goes so it stays inside the window: at a point (a right-click or long press), below a button,
 * or beside a menu item (a submenu). It flips to the other side when there's no room and is then kept inside the
 * window's margins. `origin` is the corner it grows from, for the opening animation.
 */

export type Anchor = { kind: 'point'; x: number; y: number } | { kind: 'below' | 'beside'; rect: Rect };

export interface Rect {
	left: number;
	top: number;
	right: number;
	bottom: number;
}

export interface Placement {
	left: number;
	top: number;
	origin: string;
}

const GAP = 4;

export function place(size: { width: number; height: number }, anchor: Anchor, view: { width: number; height: number }, margin = 8): Placement {
	const { width: w, height: h } = size;
	let left: number, top: number, fromRight: boolean, fromBottom: boolean;
	if (anchor.kind === 'point') {
		fromRight = anchor.x + w > view.width - margin;
		fromBottom = anchor.y + h > view.height - margin;
		left = fromRight ? anchor.x - w : anchor.x;
		top = fromBottom ? anchor.y - h : anchor.y;
	} else if (anchor.kind === 'below') {
		// Lined up with the button's right edge, as the "…" buttons sit at the right of their rows.
		const r = anchor.rect;
		fromRight = r.right - w >= margin;
		left = fromRight ? r.right - w : r.left;
		fromBottom = r.bottom + GAP + h > view.height - margin && r.top - GAP - h >= margin;
		top = fromBottom ? r.top - GAP - h : r.bottom + GAP;
	} else {
		const r = anchor.rect;
		fromRight = r.right + w > view.width - margin;
		left = fromRight ? r.left - w : r.right;
		fromBottom = r.top + h > view.height - margin;
		top = fromBottom ? r.bottom - h : r.top;
	}
	return {
		left: clamp(left, margin, view.width - margin - w),
		top: clamp(top, margin, view.height - margin - h),
		origin: `${fromBottom ? 'bottom' : 'top'} ${fromRight ? 'right' : 'left'}`
	};
}

/** `value` kept between `min` and `max`; `min` wins when the window is too small for both. */
function clamp(value: number, min: number, max: number): number {
	return Math.max(min, Math.min(value, max));
}
