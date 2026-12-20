import type { BookmarkRecord, TagMark, TagRecord } from '#lib/core/types.ts';

/**
 * Tags without the rest of the library: how a name becomes a tag's id, how names compare, and how two copies of a
 * bookmark's tags merge. The store and sync both merge bookmarks this way, so neither imports the other.
 */

/** A tag name as typed, tidied: trimmed, with runs of spaces made one. */
export function cleanTagName(name: string): string {
	return name.trim().replace(/\s+/g, ' ');
}

/** The form names are compared in: two names with the same key are the same tag. */
export function tagKey(name: string): string {
	return cleanTagName(name).normalize('NFC').toLowerCase();
}

/**
 * A 53-bit hash of a string (cyrb53), as hex. Not for security: it only has to spread names out, the same way on
 * every device.
 */
function hash(text: string): string {
	let h1 = 0xdeadbeef;
	let h2 = 0x41c6ce57;
	for (let i = 0; i < text.length; i++) {
		const c = text.charCodeAt(i);
		h1 = Math.imul(h1 ^ c, 2654435761);
		h2 = Math.imul(h2 ^ c, 1597334677);
	}
	h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
	h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
	return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(16);
}

/**
 * The id a new tag with this name gets. It comes from the name, so two devices that each make "Recipes" before they
 * sync make the same tag rather than two. When that id is already taken (a tag renamed from this name, or one deleted),
 * a number is added, the same way everywhere.
 */
export function newTagId(name: string, taken: (id: string) => boolean): string {
	const base = `t-${hash(tagKey(name))}`;
	if (!taken(base)) return base;
	for (let n = 2; ; n++) if (!taken(`${base}-${n}`)) return `${base}-${n}`;
}

/** Which of two marks for one tag to keep: the later; on a tie, taking the tag off, so every device agrees. */
function newerMark(a: TagMark, b: TagMark): TagMark {
	if (a.at !== b.at) return a.at > b.at ? a : b;
	return a.on ? b : a;
}

/** Two sets of tag marks as one, each tag's later mark kept, keys sorted (as the record check writes them). */
export function mergeMarks(a: Record<string, TagMark>, b: Record<string, TagMark>): Record<string, TagMark> {
	const out: Record<string, TagMark> = {};
	for (const id of [...new Set([...Object.keys(a), ...Object.keys(b)])].sort()) {
		const x = a[id];
		const y = b[id];
		out[id] = x && y ? newerMark(x, y) : (x ?? y)!;
	}
	return out;
}

/** `keep`, the copy of a bookmark that wins, with the tags of both copies merged in. */
export function withMergedTags(keep: BookmarkRecord, other: BookmarkRecord): BookmarkRecord {
	// A bookmark deleted for good keeps no tags.
	if (keep.deleted) return keep;
	return { ...keep, tags: mergeMarks(keep.tags, other.tags) };
}

/** The ids of the tags a bookmark has on, among those that aren't deleted. */
export function tagIdsOn(b: BookmarkRecord, tags: ReadonlyMap<string, TagRecord>): string[] {
	return Object.keys(b.tags).filter((id) => b.tags[id]!.on && tags.get(id) && !tags.get(id)!.deleted);
}
