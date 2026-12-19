/**
 * The widths of the resizable panes (the folder sidebar and the edit pane), each kept per device in localStorage: a
 * phone and a desktop want different widths, so they don't sync. A width is stored as chosen and fitted to the window
 * when shown.
 */

/** A pane's narrowest and default widths. Its widest depends on the window, so callers work it out. */
export interface WidthLimits {
	min: number;
	default: number;
}

export const SIDEBAR: WidthLimits = { min: 200, default: 288 };
export const EDIT_PANE: WidthLimits = { min: 320, default: 440 };
/** The most of the window's width the sidebar may take. */
export const SIDEBAR_MAX_SHARE = 0.4;
/** The most of the window's width the edit pane may take. */
export const EDIT_MAX_SHARE = 0.5;
/** What the bookmark list keeps when the edit pane widens beside it. */
export const LIST_MIN = 360;

/** The widest the sidebar can be in a window this wide, never below its minimum. */
export function sidebarMax(windowWidth: number): number {
	return Math.max(SIDEBAR.min, Math.floor(windowWidth * SIDEBAR_MAX_SHARE));
}

/** The widest the edit pane can be beside a sidebar this wide, leaving the list its room; never below its minimum. */
export function editMax(windowWidth: number, sidebarWidth: number): number {
	return Math.max(EDIT_PANE.min, Math.min(Math.floor(windowWidth * EDIT_MAX_SHARE), windowWidth - sidebarWidth - LIST_MIN));
}

/** A width kept between `min` and `max`. */
export function fitWidth(width: number, min: number, max: number): number {
	return Math.round(Math.min(Math.max(width, min), Math.max(min, max)));
}

function read(key: string): string | null {
	try {
		return localStorage.getItem(key);
	} catch {
		return null;
	}
}

function write(key: string, value: string): void {
	try {
		localStorage.setItem(key, value);
	} catch {
		// Storage can be off (a private window, a full disk): the choice just lasts for this visit.
	}
}

export class PaneWidthState {
	width: number = $state(0);
	#key: string;
	#limits: WidthLimits;

	constructor(key: string, limits: WidthLimits) {
		this.#key = key;
		this.#limits = limits;
		const w = Number(read(key));
		this.width = Number.isFinite(w) && w > 0 ? w : limits.default;
	}

	/** Sets the width while dragging, without saving it. `max` is the widest it can be in this window. */
	preview(width: number, max: number): void {
		this.width = fitWidth(width, this.#limits.min, max);
	}

	/** Sets the width and saves it. */
	setWidth(width: number, max: number): void {
		this.preview(width, max);
		write(this.#key, String(this.width));
	}

	reset(): void {
		this.width = this.#limits.default;
		write(this.#key, String(this.width));
	}
}
