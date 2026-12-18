/**
 * How All bookmarks is listed, kept per device in localStorage like the sidebar's width. It's every folder at once,
 * so it has no order of its own to drag into: Manual isn't offered.
 */

import { SORTS, type Sort } from '#lib/core/types.ts';

export const ALL_SORTS = SORTS.filter((s) => s !== 'manual');
export const ALL_SORT_DEFAULT: Sort = 'date-desc';

const KEY = 'all-bookmarks-sort';

/** A kept value as a sort All bookmarks offers, else the default. */
export function allSortFrom(value: string | null): Sort {
	return ALL_SORTS.find((s) => s === value) ?? ALL_SORT_DEFAULT;
}

export class AllSortState {
	sort = $state(ALL_SORT_DEFAULT);

	constructor() {
		try {
			this.sort = allSortFrom(localStorage.getItem(KEY));
		} catch {
			// Storage can be off (a private window): the default it is.
		}
	}

	set(sort: Sort): void {
		this.sort = allSortFrom(sort);
		try {
			localStorage.setItem(KEY, this.sort);
		} catch {
			// The choice just lasts for this visit.
		}
	}
}
