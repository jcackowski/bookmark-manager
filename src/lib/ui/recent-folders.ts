/**
 * The folders last chosen on this device, for a bookmark or to move folders into, kept in localStorage, for "Recently used"
 * in the Save tab and the folder chooser.
 */

import { liveFolder, type Library } from '#lib/core/library.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';

const KEY = 'recent-folders';
/** How many are listed. */
const LISTED = 3;
/** How many are kept: more than are listed, so older ones can stand in for folders that have gone. */
const KEPT = 10;

function kept(): string[] {
	try {
		const ids: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
		return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : [];
	} catch {
		// Storage can be off (a private window), or hold something else.
		return [];
	}
}

/** The ids of the last folders chosen that `fits` allows, newest first, without Unsorted or any that are gone or in Trash. */
export function recentFolders(lib: Library, fits: (id: string) => boolean = () => true): string[] {
	return kept()
		.filter((id) => liveFolder(lib, id) && fits(id))
		.slice(0, LISTED);
}

/** Puts a folder just chosen first. Unsorted isn't kept: it always has its own row. */
export function rememberFolder(id: string): void {
	if (id === UNSORTED_ID) return;
	try {
		localStorage.setItem(KEY, JSON.stringify([id, ...kept().filter((k) => k !== id)].slice(0, KEPT)));
	} catch {
		// It just isn't listed next time.
	}
}
