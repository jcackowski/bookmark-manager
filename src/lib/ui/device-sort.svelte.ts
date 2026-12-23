/**
 * How a list that isn't a folder (All bookmarks, Trash) is sorted, kept per device in localStorage like the panes'
 * widths. Neither has an order of its own to drag into, so Manual isn't offered.
 */

import { SORTS, type Sort } from '#lib/core/types.ts';

export const LIST_SORTS = SORTS.filter((s) => s !== 'manual');
export const LIST_SORT_DEFAULT: Sort = 'date-desc';

/** A kept value as a sort these lists offer, else the default. */
export function listSortFrom(value: string | null): Sort {
	return LIST_SORTS.find((s) => s === value) ?? LIST_SORT_DEFAULT;
}

export class DeviceSortState {
	sort: Sort = $state(LIST_SORT_DEFAULT);
	#key: string;

	constructor(key: string) {
		this.#key = key;
		try {
			this.sort = listSortFrom(localStorage.getItem(key));
		} catch {
			// Storage can be off (a private window): the default it is.
		}
	}

	set(sort: Sort): void {
		this.sort = listSortFrom(sort);
		try {
			localStorage.setItem(this.#key, this.sort);
		} catch {
			// The choice just lasts for this visit.
		}
	}
}

/** How the Tags page lists tags: by name, or the most used first. */
export const TAG_SORTS = ['name', 'count'] as const;
export type TagSort = (typeof TAG_SORTS)[number];
export const TAG_SORT_LABELS: Record<TagSort, string> = { name: 'Name, A to Z', count: 'Most bookmarks' };

/** The Tags page's sort, kept per device. */
export class TagSortState {
	sort: TagSort = $state('name');
	#key: string;

	constructor(key: string) {
		this.#key = key;
		try {
			this.sort = TAG_SORTS.find((s) => s === localStorage.getItem(key)) ?? 'name';
		} catch {
			// Storage can be off (a private window): the default it is.
		}
	}

	set(sort: TagSort): void {
		this.sort = sort;
		try {
			localStorage.setItem(this.#key, sort);
		} catch {
			// The choice just lasts for this visit.
		}
	}
}
