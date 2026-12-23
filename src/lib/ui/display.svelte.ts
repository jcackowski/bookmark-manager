/**
 * How bookmarks are listed, kept per device in localStorage like the panes' widths: a phone and a desktop want
 * different layouts, so the choices don't sync. They apply to every list of bookmarks.
 */

export const LAYOUTS = ['list', 'compact', 'grid'] as const;
export type Layout = (typeof LAYOUTS)[number];

/** Whether a preview image is cropped to fill its tile, or shown whole inside it. */
export const IMAGE_FITS = ['fill', 'fit'] as const;
export type ImageFit = (typeof IMAGE_FITS)[number];

export const COLUMNS = [1, 2, 3, 4, 5, 6] as const;

export interface Display {
	layout: Layout;
	/** Show each bookmark's notes, and its tags. Compact has room for neither. */
	notes: boolean;
	tags: boolean;
	/** The most columns Grid uses: fewer show where cards would get too narrow. */
	columns: number;
	images: ImageFit;
}

export const DISPLAY_DEFAULT: Readonly<Display> = { layout: 'list', notes: false, tags: true, columns: 3, images: 'fill' };

/** The narrowest a card gets, with the space around it: two fit across a phone. */
export const CARD_MIN = 176;

/** How many columns of cards a list this wide shows, at most `most` and never none. */
export function columnsFor(width: number, most: number): number {
	return Math.max(1, Math.min(most, Math.floor(width / CARD_MIN)));
}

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
		tags: flag(kept.tags, DISPLAY_DEFAULT.tags),
		columns: COLUMNS.find((n) => n === kept.columns) ?? DISPLAY_DEFAULT.columns,
		images: IMAGE_FITS.find((f) => f === kept.images) ?? DISPLAY_DEFAULT.images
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
