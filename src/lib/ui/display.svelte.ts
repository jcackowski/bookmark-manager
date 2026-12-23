/**
 * How bookmarks are listed, kept per device in localStorage like the panes' widths: a phone and a desktop want
 * different layouts, so the choices don't sync. They apply to every list of bookmarks.
 */

export const LAYOUTS = ['list', 'compact'] as const;
export type Layout = (typeof LAYOUTS)[number];

export interface Display {
	layout: Layout;
	/** Show each bookmark's notes, and its tags. Compact has room for neither. */
	notes: boolean;
	tags: boolean;
}

export const DISPLAY_DEFAULT: Readonly<Display> = { layout: 'list', notes: false, tags: true };

/** Kept choices as read back: each one that's missing or isn't offered is the default, and the others still count. */
export function displayFrom(value: string | null): Display {
	let kept: Partial<Record<keyof Display, unknown>> = {};
	try {
		const read: unknown = JSON.parse(value ?? '{}');
		if (read && typeof read === 'object') kept = read;
	} catch {
		// Not JSON: the defaults it is.
	}
	const flag = (v: unknown, otherwise: boolean) => (typeof v === 'boolean' ? v : otherwise);
	return {
		layout: LAYOUTS.find((l) => l === kept.layout) ?? DISPLAY_DEFAULT.layout,
		notes: flag(kept.notes, DISPLAY_DEFAULT.notes),
		tags: flag(kept.tags, DISPLAY_DEFAULT.tags)
	};
}

export class DisplayState {
	current: Display = $state.raw(DISPLAY_DEFAULT);
	#key: string;

	constructor(key: string) {
		this.#key = key;
		try {
			this.current = displayFrom(localStorage.getItem(key));
		} catch {
			// Storage can be off (a private window): the defaults it is.
		}
	}

	set(change: Partial<Display>): void {
		this.current = { ...this.current, ...change };
		try {
			localStorage.setItem(this.#key, JSON.stringify(this.current));
		} catch {
			// The choice just lasts for this visit.
		}
	}
}
