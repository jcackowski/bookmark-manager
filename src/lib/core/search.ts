import { bookmarkInTrash, newestFirst, type Library } from '#lib/core/library.ts';
import type { BookmarkRecord } from '#lib/core/types.ts';

/** The words of a search, lower-cased; empty when there is nothing to search for. */
export function searchWords(query: string): string[] {
	return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/** Whether every word appears in the bookmark's titles, address or description. */
export function matches(b: BookmarkRecord, words: string[]): boolean {
	const hay = `${b.title}\n${b.pageTitle}\n${b.url}\n${b.description}`.toLowerCase();
	return words.every((w) => hay.includes(w));
}

/** Bookmarks in every folder that match the search, newest first. Trash is left out. */
export function search(lib: Library, query: string): BookmarkRecord[] {
	const words = searchWords(query);
	if (!words.length) return [];
	return [...lib.bookmarks.values()].filter((b) => !b.deleted && matches(b, words) && !bookmarkInTrash(lib, b)).sort(newestFirst);
}
