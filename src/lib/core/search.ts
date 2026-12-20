import { bookmarkInTrash, newestFirst, tagsOf, type Library } from '#lib/core/library.ts';
import type { BookmarkRecord } from '#lib/core/types.ts';

/** The words of a search, lower-cased; empty when there is nothing to search for. */
export function searchWords(query: string): string[] {
	return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/** Whether every word appears in the bookmark's titles, address, notes or tag names (`tagNames`). */
export function matches(b: BookmarkRecord, words: string[], tagNames: readonly string[] = []): boolean {
	const hay = `${b.title}\n${b.pageTitle}\n${b.url}\n${b.notes}\n${tagNames.join('\n')}`.toLowerCase();
	return words.every((w) => hay.includes(w));
}

/** Bookmarks in every folder that match the search, newest first. Trash is left out. */
export function search(lib: Library, query: string): BookmarkRecord[] {
	const words = searchWords(query);
	if (!words.length) return [];
	const names = (b: BookmarkRecord) => tagsOf(lib, b).map((t) => t.name);
	return [...lib.bookmarks.values()].filter((b) => !b.deleted && !bookmarkInTrash(lib, b) && matches(b, words, names(b))).sort(newestFirst);
}
