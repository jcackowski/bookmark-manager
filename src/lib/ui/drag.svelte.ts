import type { Attachment } from 'svelte/attachments';
import type { SelectionKind } from '#lib/ui/selection.svelte.ts';

/** What is being dragged: one folder or bookmark, or a batch of the chosen ones, in order. */
export interface DragPayload {
	kind: SelectionKind;
	ids: string[];
	/** What the badge beside the pointer says: the item's name, or "3 bookmarks". */
	label: string;
}

export type DropWhere = 'before' | 'after' | 'inside';

export type DropAxis = 'x' | 'y';

/**
 * A row under the pointer that can take the drop: `data-drop-kind` and `data-drop-id` on the element. With
 * `data-drop-only` it takes only that kind of thing.
 */
export interface DropHit {
	kind: SelectionKind;
	id: string;
	rect: DOMRect;
	x: number;
	y: number;
	/** Which way the row's neighbours lie: down the page, or across it (`data-drop-axis="x"`: cards in columns). */
	axis: DropAxis;
}

export interface DropTarget {
	kind: SelectionKind;
	id: string;
	where: DropWhere;
	rect: DOMRect;
	axis: DropAxis;
	/** Set when the drop can't happen here, saying why: no line is drawn, and dropping shows this. */
	blocked?: string;
}

export interface DragRules {
	/** The drop target for a row under the pointer, or null when the row can't take it. */
	resolve(payload: DragPayload, hit: DropHit): DropTarget | null;
	drop(payload: DragPayload, target: DropTarget): void;
}

/**
 * Where on a row a drop lands, from how far down it the pointer is, or how far across it for cards in columns. With edges and inside both allowed (a folder onto a
 * folder), the first and last quarters put it before or after and the middle inside; with edges alone, the first or
 * second half; with inside alone, anywhere.
 */
export function dropZone(
	{ rect, x, y, axis }: { rect: Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>; x: number; y: number; axis: DropAxis },
	allow: { edges: boolean; inside: boolean }
): DropWhere | null {
	const [at, size] = axis === 'x' ? [x - rect.left, rect.width] : [y - rect.top, rect.height];
	const f = size > 0 ? at / size : 0.5;
	if (allow.edges && allow.inside) return f < 0.25 ? 'before' : f > 0.75 ? 'after' : 'inside';
	if (allow.edges) return f < 0.5 ? 'before' : 'after';
	return allow.inside ? 'inside' : null;
}

/** How far a mouse moves with the button down before it counts as a drag rather than a click. */
const THRESHOLD = 4;
/** How close to a scrolling edge the pointer gets before the pane scrolls, and the fastest it scrolls per frame. */
const EDGE = 48;
const SPEED = 16;

function scrollerAt(el: Element | null): Element {
	for (let e = el; e && e !== document.body; e = e.parentElement) {
		const { overflowY } = getComputedStyle(e);
		if ((overflowY === 'auto' || overflowY === 'scroll') && e.scrollHeight > e.clientHeight) return e;
	}
	return document.scrollingElement ?? document.documentElement;
}

/**
 * Dragging folders and bookmarks with pointer events. A mouse drags a row from anywhere but its controls, once it
 * moves a few pixels; touch drags only from a row's grip (`data-drag-handle`), so a swipe still scrolls and a long
 * press still opens the menu. The pane under the pointer scrolls near its edges, Escape cancels, and the click that
 * ends a drag is swallowed. What can go where, and what a drop does, are `rules`, from the manager.
 */
export class DragState {
	current = $state.raw<{ payload: DragPayload; x: number; y: number; target: DropTarget | null } | null>(null);
	#rules: DragRules;
	#frame = 0;

	constructor(rules: DragRules) {
		this.#rules = rules;
	}

	#hit(x: number, y: number, payload: DragPayload): DropTarget | null {
		const el = document.elementFromPoint(x, y)?.closest<HTMLElement>('[data-drop-kind]');
		if (!el || (el.dataset.dropOnly && el.dataset.dropOnly !== payload.kind)) return null;
		const kind = el.dataset.dropKind as SelectionKind;
		return this.#rules.resolve(payload, { kind, id: el.dataset.dropId!, rect: el.getBoundingClientRect(), x, y, axis: el.dataset.dropAxis === 'x' ? 'x' : 'y' });
	}

	#move(x: number, y: number) {
		const c = this.current;
		if (c) this.current = { ...c, x, y, target: this.#hit(x, y, c.payload) };
	}

	#scroll = () => {
		const c = this.current;
		if (!c) return;
		const scroller = scrollerAt(document.elementFromPoint(c.x, c.y));
		const box = scroller === document.scrollingElement ? { top: 0, bottom: innerHeight } : scroller.getBoundingClientRect();
		const up = box.top + EDGE - c.y;
		const down = c.y - (box.bottom - EDGE);
		const by = up > 0 ? -Math.ceil((SPEED * Math.min(up, EDGE)) / EDGE) : down > 0 ? Math.ceil((SPEED * Math.min(down, EDGE)) / EDGE) : 0;
		if (by) {
			scroller.scrollTop += by;
			this.#move(c.x, c.y);
		}
		this.#frame = requestAnimationFrame(this.#scroll);
	};

	#start(payload: DragPayload, x: number, y: number) {
		getSelection()?.removeAllRanges();
		document.body.classList.add('dragging');
		this.current = { payload, x, y, target: null };
		this.#move(x, y);
		this.#frame = requestAnimationFrame(this.#scroll);
	}

	#end(drop: boolean) {
		const c = this.current;
		cancelAnimationFrame(this.#frame);
		document.body.classList.remove('dragging');
		this.current = null;
		if (drop && c?.target) this.#rules.drop(c.payload, c.target);
	}

	/** The attachment for a draggable row. `payload` is read when a drag starts; null means the row can't be dragged. */
	source(payload: () => DragPayload | null): Attachment<HTMLElement> {
		return (el) => {
			const onpointerdown = (e: PointerEvent) => {
				if (e.button !== 0 || this.current) return;
				const t = e.target as HTMLElement;
				const touch = e.pointerType === 'touch';
				if (touch ? !t.closest('[data-drag-handle]') : t.closest('input, button, select, textarea, [data-menu-button], .twisty, .box')) return;
				const p = payload();
				if (!p) return;
				const x0 = e.clientX;
				const y0 = e.clientY;
				let dragging = false;
				const id = e.pointerId;

				const move = (m: PointerEvent) => {
					if (m.pointerId !== id) return;
					if (!dragging) {
						if (Math.hypot(m.clientX - x0, m.clientY - y0) < THRESHOLD) return;
						dragging = true;
						el.setPointerCapture(id);
						this.#start(p, m.clientX, m.clientY);
					}
					m.preventDefault();
					this.#move(m.clientX, m.clientY);
				};
				const key = (k: KeyboardEvent) => {
					if (k.key !== 'Escape' || !dragging) return;
					k.preventDefault();
					k.stopPropagation();
					finish(false);
				};
				const up = (u: PointerEvent) => {
					if (u.pointerId === id) finish(u.type === 'pointerup');
				};
				const finish = (drop: boolean) => {
					window.removeEventListener('pointermove', move);
					window.removeEventListener('pointerup', up);
					window.removeEventListener('pointercancel', up);
					window.removeEventListener('keydown', key, true);
					if (!dragging) return;
					if (el.hasPointerCapture(id)) el.releasePointerCapture(id);
					// The click that follows the pointerup would open the row: swallow it.
					const swallow = (c: MouseEvent) => {
						c.stopPropagation();
						c.preventDefault();
					};
					window.addEventListener('click', swallow, { capture: true, once: true });
					setTimeout(() => window.removeEventListener('click', swallow, { capture: true }), 0);
					this.#end(drop);
				};

				window.addEventListener('pointermove', move);
				window.addEventListener('pointerup', up);
				window.addEventListener('pointercancel', up);
				window.addEventListener('keydown', key, true);
				if (touch) {
					dragging = true;
					el.setPointerCapture(id);
					this.#start(p, x0, y0);
				}
			};
			el.addEventListener('pointerdown', onpointerdown);
			return () => el.removeEventListener('pointerdown', onpointerdown);
		};
	}
}
