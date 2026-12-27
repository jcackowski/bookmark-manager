import { bookmarkInTrash, newestFirst, tagsOf, type Library } from '#lib/core/library.ts';
import { shownTitle, type BookmarkRecord } from '#lib/core/types.ts';

/** The words of a search, lower-cased; empty when there is nothing to search for. */
export function searchWords(query: string): string[] {
	return query.toLowerCase().split(/\s+/).filter(Boolean);
}

/** Whether every word appears in the bookmark's titles, address, notes or tag names (`tagNames`). */
export function matches(b: BookmarkRecord, words: string[], tagNames: readonly string[] = []): boolean {
	const hay = `${b.title}\n${b.pageTitle}\n${b.url}\n${b.notes}\n${tagNames.join('\n')}`.toLowerCase();
	return words.every((w) => hay.includes(w));
}

/** How much of the search a bookmark's shown title holds: 2 for every word, 1 for some, 0 for none. */
function titleRank(b: BookmarkRecord, words: string[]): number {
	const title = shownTitle(b).toLowerCase();
	const found = words.filter((w) => title.includes(w)).length;
	return found === words.length ? 2 : found ? 1 : 0;
}

/**
 * Bookmarks in every folder that match the search: those with every word in the title shown come first, then those
 * with some, then those found only by their address, notes or tags; newest first within each. Trash is left out.
 */
export function search(lib: Library, query: string): BookmarkRecord[] {
	const words = searchWords(query);
	if (!words.length) return [];
	const names = (b: BookmarkRecord) => tagsOf(lib, b).map((t) => t.name);
	return [...lib.bookmarks.values()]
		.filter((b) => !b.deleted && !bookmarkInTrash(lib, b) && matches(b, words, names(b)))
		.map((b) => ({ b, rank: titleRank(b, words) }))
		.sort((x, y) => y.rank - x.rank || newestFirst(x.b, y.b))
		.map(({ b }) => b);
}
