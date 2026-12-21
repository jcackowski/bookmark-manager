/**
 * The stored records. Each is one JSON file in the bookmarks folder: folders/<id>.json, bookmarks/<id>.json,
 * tags/<id>.json and settings/settings.json.
 * Times are ISO 8601 strings in UTC, so they compare as text. `deleted` is a tombstone: the record stays so a
 * deletion reaches other devices instead of the old copy coming back, but everything it said is erased (see
 * `erased`), so deleted for good means gone.
 */

/** The record format. Raise it when a stored shape changes, and add an upgrade step for the old one (upgrade.ts). */
export const FORMAT = 7;

/** The folder every device has, under the same id, so quick saves always have somewhere to go. */
export const UNSORTED_ID = 'unsorted';

/** How a folder's bookmarks are listed. `manual` is by each bookmark's `order`, which dragging changes. */
export const SORTS = ['manual', 'date-desc', 'date-asc', 'name-asc', 'name-desc'] as const;
export type Sort = (typeof SORTS)[number];

/** How the top-level folders are listed in the sidebar. `manual` is by each folder's `order`, which dragging changes. */
export const FOLDER_SORTS = ['manual', 'name-asc', 'name-desc'] as const;
export type FolderSort = (typeof FOLDER_SORTS)[number];

/** The id of the one settings record. */
export const SETTINGS_ID = 'settings';

/** Settings that follow you to every device, in one record under SETTINGS_ID. Without it, each has its default. */
export interface SettingsRecord {
	format: typeof FORMAT;
	id: string;
	/** How the top-level folders are listed. */
	topFolderSort: FolderSort;
	updated: string;
}

/**
 * A folder's own icon: the plain folder in a color (an id in FOLDER_COLORS), or a picture from one of the icon
 * families, by its family and file name. One this version doesn't have shows as the plain folder.
 */
export type FolderIcon = { kind: 'color'; color: string } | { kind: 'picture'; family: string; name: string };

export interface FolderRecord {
	format: typeof FORMAT;
	id: string;
	name: string;
	/** The folder this one is inside; null at the top level. */
	parentId: string | null;
	/** Position among its siblings, lowest first. */
	order: number;
	/** How its bookmarks are listed. */
	sort: Sort;
	/** Its own icon; null for the plain folder. */
	icon: FolderIcon | null;
	updated: string;
	/** When it was moved to Trash, with everything inside it; null when it isn't in Trash. */
	trashed: string | null;
	deleted: string | null;
}

export interface BookmarkRecord {
	format: typeof FORMAT;
	id: string;
	url: string;
	/** The page's own title when it was saved. */
	pageTitle: string;
	/** Your own title, shown in place of the page's when not empty. */
	title: string;
	/** Your own notes about the page. */
	notes: string;
	folderId: string;
	/**
	 * Its tags, by tag id: each one on or off, and when that was last set. A tag taken off stays here as off, so the
	 * removal can win when two devices' copies merge. Tags that are deleted are ignored.
	 */
	tags: Record<string, TagMark>;
	/** Position in its folder under the manual sort, lowest first. New bookmarks get minus their creation time, so they come first. */
	order: number;
	/** The page's preview image (its og:image), or ''. */
	image: string;
	/** The site's icon (its apple-touch-icon or favicon), shown when there's no preview image; or ''. */
	icon: string;
	created: string;
	updated: string;
	/** When it was moved to Trash; null when it isn't in Trash. */
	trashed: string | null;
	deleted: string | null;
}

/** Whether a bookmark has a tag, and when that was last set. */
export interface TagMark {
	on: boolean;
	at: string;
}

/** A free label on bookmarks, across folders. Bookmarks refer to it by id, so a rename changes this record only. */
export interface TagRecord {
	format: typeof FORMAT;
	id: string;
	name: string;
	updated: string;
	deleted: string | null;
}

export type RecordKind = 'folder' | 'bookmark' | 'tag' | 'settings';

/** The folder in the bookmarks folder that holds each kind of record. */
export const RECORD_DIRS: Record<RecordKind, string> = { folder: 'folders', bookmark: 'bookmarks', tag: 'tags', settings: 'settings' };

/** Where a record of this kind is stored. */
export function recordPath(kind: RecordKind, id: string): string {
	return `${RECORD_DIRS[kind]}/${id}.json`;
}

/** The title to show for a bookmark: yours, else the page's, else its address. */
export function shownTitle(b: Pick<BookmarkRecord, 'title' | 'pageTitle' | 'url'>): string {
	return b.title.trim() || b.pageTitle.trim() || b.url;
}

/** An address as shown under a title: no scheme, no "www.", no trailing slash. */
export function shownUrl(url: string): string {
	return url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
}

/** A page's host, without "www.", as shown beside a bookmark: the shortened address when it has none. */
export function shownHost(url: string): string {
	try {
		const host = new URL(url).hostname.replace(/^www\./i, '');
		if (host) return host;
	} catch {
		// Not an address the browser can read: fall through to the address itself.
	}
	return shownUrl(url);
}

/** The shortened address, cut to `max` characters with an ellipsis: a hint at the page without a line of noise. */
export function clippedUrl(url: string, max = 80): string {
	const shown = shownUrl(url);
	return shown.length > max ? `${shown.slice(0, max - 1)}…` : shown;
}

/** The manual-sort position a new bookmark starts at: minus its creation time, so newer bookmarks come first. */
export function startOrder(created: string): number {
	return -Date.parse(created);
}

/**
 * A record deleted for good, as it's kept: its id, format and times, with every other field emptied. A tombstone holds
 * nothing of what the folder, bookmark or tag said. Works on any record of these kinds, or on a stored one being
 * upgraded.
 */
export function erased<R extends { deleted: string | null }>(r: R): R {
	const when = r.deleted;
	if (!when) return r;
	if ('url' in r) return { ...r, url: '', pageTitle: '', title: '', notes: '', folderId: UNSORTED_ID, tags: {}, order: 0, image: '', icon: '', created: when, trashed: null };
	if ('parentId' in r) return { ...r, name: '', parentId: null, order: 0, sort: 'manual', icon: null, trashed: null };
	return { ...r, name: '' };
}
