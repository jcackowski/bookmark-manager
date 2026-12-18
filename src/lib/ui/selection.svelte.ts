import { createContext } from 'svelte';
import { SvelteSet } from 'svelte/reactivity';

export type SelectionKind = 'folder' | 'bookmark';

/** The ids from `a` to `b` in `order`, both included, in order. Just `b` when `a` isn't there. */
export function rangeBetween(order: readonly string[], a: string | null, b: string): string[] {
	const i = a === null ? -1 : order.indexOf(a);
	const j = order.indexOf(b);
	if (j < 0) return [];
	if (i < 0) return [b];
	return order.slice(Math.min(i, j), Math.max(i, j) + 1);
}

/**
 * The folders or bookmarks chosen for a batch action: one kind at a time, so choosing a bookmark lets go of chosen
 * folders. Select mode (on touch, from a menu's Select) makes a tap choose instead of open. Callers show and act on
 * only the chosen ids that are still in view, so ids that disappear need no clean-up here.
 */
export class SelectionState {
	kind = $state<SelectionKind | null>(null);
	readonly ids = new SvelteSet<string>();
	mode = $state(false);
	/** Where a Shift-click range starts: the last one toggled. */
	#anchor: string | null = null;

	has(kind: SelectionKind, id: string): boolean {
		return this.kind === kind && this.ids.has(id);
	}

	/** Whether anything of this kind is chosen, or select mode is on for it. */
	active(kind: SelectionKind): boolean {
		return this.kind === kind && (this.ids.size > 0 || this.mode);
	}

	#use(kind: SelectionKind) {
		if (this.kind === kind) return;
		this.ids.clear();
		this.mode = false;
		this.kind = kind;
	}

	/**
	 * With nothing of this kind chosen yet, the open item (`current`: the bookmark being edited, the open folder) counts
	 * as chosen, so the first Ctrl- or Shift-click builds on it, as in a file manager.
	 */
	#begin(kind: SelectionKind, current: string | null) {
		this.#use(kind);
		if (this.ids.size || !current) return;
		this.ids.add(current);
		this.#anchor = current;
	}

	/** Chooses `id`, or lets it go. `current` is the open item, chosen too when nothing is chosen yet. */
	toggle(kind: SelectionKind, id: string, current: string | null = null): void {
		this.#begin(kind, current === id ? null : current);
		if (this.ids.has(id)) this.ids.delete(id);
		else this.ids.add(id);
		this.#anchor = id;
	}

	/**
	 * Chooses every id from the last one toggled to `id`, in `order`, on top of what's chosen already. With nothing
	 * chosen yet, the range starts at the open item, `current`.
	 */
	extend(kind: SelectionKind, order: readonly string[], id: string, current: string | null = null): void {
		this.#begin(kind, current);
		for (const r of rangeBetween(order, this.#anchor, id)) this.ids.add(r);
		this.#anchor = id;
	}

	set(kind: SelectionKind, ids: Iterable<string>): void {
		this.#use(kind);
		this.ids.clear();
		for (const id of ids) this.ids.add(id);
	}

	/** Turns on select mode with `id` chosen. */
	start(kind: SelectionKind, id: string): void {
		this.#use(kind);
		this.mode = true;
		this.ids.add(id);
		this.#anchor = id;
	}

	clear(): void {
		this.ids.clear();
		this.mode = false;
		this.kind = null;
		this.#anchor = null;
	}
}

export const [getSelection, setSelection] = createContext<SelectionState>();
