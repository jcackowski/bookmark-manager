/**
 * The folder sidebar's width and whether it's hidden, kept per device in localStorage (a phone and a desktop want
 * different widths, so this doesn't sync). The width is stored as chosen and fitted to the window when shown.
 */

export const SIDEBAR_MIN = 200;
export const SIDEBAR_DEFAULT = 288;
/** The most of the window's width the sidebar may take. */
export const SIDEBAR_MAX_SHARE = 0.4;

const WIDTH_KEY = 'sidebar-width';
const HIDDEN_KEY = 'sidebar-hidden';

/** The widest the sidebar can be in a window this wide, never below the minimum. */
export function maxWidth(windowWidth: number): number {
	return Math.max(SIDEBAR_MIN, Math.floor(windowWidth * SIDEBAR_MAX_SHARE));
}

/** A width kept between the minimum and the window's maximum. */
export function fitWidth(width: number, windowWidth: number): number {
	return Math.round(Math.min(Math.max(width, SIDEBAR_MIN), maxWidth(windowWidth)));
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

export class SidebarState {
	width = $state(SIDEBAR_DEFAULT);
	hidden = $state(false);

	constructor() {
		const w = Number(read(WIDTH_KEY));
		if (Number.isFinite(w) && w > 0) this.width = w;
		this.hidden = read(HIDDEN_KEY) === 'true';
	}

	/** Sets the width while dragging, without saving it. */
	preview(width: number, windowWidth: number): void {
		this.width = fitWidth(width, windowWidth);
	}

	/** Sets the width and saves it. */
	setWidth(width: number, windowWidth: number): void {
		this.preview(width, windowWidth);
		this.save();
	}

	save(): void {
		write(WIDTH_KEY, String(this.width));
	}

	reset(): void {
		this.width = SIDEBAR_DEFAULT;
		this.save();
	}

	toggle(): void {
		this.hidden = !this.hidden;
		write(HIDDEN_KEY, String(this.hidden));
	}
}
