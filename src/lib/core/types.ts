/**
 * The stored records. Each is one JSON file in the bookmarks folder: folders/<id>.json and bookmarks/<id>.json.
 * Times are ISO 8601 strings in UTC, so they compare as text. `deleted` is a tombstone: the record stays so a
 * deletion reaches other devices instead of the old copy coming back.
 */

/** The record format. Raise it when a stored shape changes, and add an upgrade step for the old one. */
export const FORMAT = 1;

/** The folder every device has, under the same id, so quick saves always have somewhere to go. */
export const UNSORTED_ID = 'unsorted';

export interface FolderRecord {
	format: typeof FORMAT;
	id: string;
	name: string;
	/** The folder this one is inside; null at the top level. */
	parentId: string | null;
	/** Position among its siblings, lowest first. */
	order: number;
	updated: string;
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
	description: string;
	folderId: string;
	/** Tag ids (the tags phase); empty until then. */
	tags: string[];
	created: string;
	updated: string;
	deleted: string | null;
}

export type RecordKind = 'folder' | 'bookmark';

export type AnyRecord = ({ kind: 'folder' } & FolderRecord) | ({ kind: 'bookmark' } & BookmarkRecord);

/** Where a record of this kind is stored. */
export function recordPath(kind: RecordKind, id: string): string {
	return `${kind === 'folder' ? 'folders' : 'bookmarks'}/${id}.json`;
}

/** The title to show for a bookmark: yours, else the page's, else its address. */
export function shownTitle(b: Pick<BookmarkRecord, 'title' | 'pageTitle' | 'url'>): string {
	return b.title.trim() || b.pageTitle.trim() || b.url;
}

/** An address as shown under a title: no scheme, no "www.", no trailing slash. */
export function shownUrl(url: string): string {
	return url.replace(/^https?:\/\//i, '').replace(/^www\./i, '').replace(/\/$/, '');
}
