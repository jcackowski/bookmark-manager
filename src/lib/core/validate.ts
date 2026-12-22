import { erased, FOLDER_SORTS, FORMAT, SETTINGS_ID, SORTS, type BookmarkRecord, type FolderIcon, type FolderRecord, type FolderSort, type SettingsRecord, type Sort, type TagMark, type TagRecord } from '#lib/core/types.ts';

/**
 * One check per stored record type, run on every read and before every write. Each returns the value with exactly
 * the fields of its type, or throws an Error saying what is wrong with it.
 */

type Fields = Record<string, unknown>;

export const ID = /^[a-z0-9-]{1,64}$/;

/** The longest name, title or address kept; longer values are refused rather than cut. */
export const MAX_TEXT = 2000;
export const MAX_NOTES = 10_000;
/** The longest tag name, and the most tags (on or off) one bookmark keeps. */
export const MAX_TAG = 100;
export const MAX_MARKS = 1000;

function fields(value: unknown): Fields {
	if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('it is not an object');
	return value as Fields;
}

function checkFormat(o: Fields): typeof FORMAT {
	if (o.format !== FORMAT) throw new Error('it was made by another version of the app');
	return FORMAT;
}

function text(o: Fields, key: string, max = MAX_TEXT): string {
	const v = o[key];
	if (typeof v !== 'string') throw new Error(`"${key}" is missing or not text`);
	if (v.length > max) throw new Error(`"${key}" is longer than ${max} characters`);
	return v;
}

function id(o: Fields, key: string): string {
	const v = text(o, key);
	if (!ID.test(v)) throw new Error(`"${key}" is not a valid id`);
	return v;
}

function idOrNull(o: Fields, key: string): string | null {
	return o[key] === null ? null : id(o, key);
}

function time(o: Fields, key: string): string {
	const v = text(o, key);
	if (Number.isNaN(Date.parse(v))) throw new Error(`"${key}" is not a date and time`);
	return v;
}

function timeOrNull(o: Fields, key: string): string | null {
	return o[key] === null ? null : time(o, key);
}

function number(o: Fields, key: string): number {
	const v = o[key];
	if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`"${key}" is missing or not a number`);
	return v;
}

function sort(o: Fields): Sort {
	const v = o.sort;
	if (!SORTS.includes(v as Sort)) throw new Error('"sort" is not one of the sorts');
	return v as Sort;
}

/** A color's id, or an icon family's or picture's name: it becomes part of a style or a file's address. */
const ICON_NAME = /^[a-z0-9-]{1,100}$/;

/** A folder's icon. A name this version doesn't have is kept, since another version may: it shows as the plain folder. */
function folderIcon(o: Fields): FolderIcon | null {
	if (o.icon === null) return null;
	const i = fields(o.icon);
	const name = (key: string) => {
		const v = i[key];
		if (typeof v !== 'string' || !ICON_NAME.test(v)) throw new Error(`"icon.${key}" is not a valid name`);
		return v;
	};
	if (i.kind === 'color') return { kind: 'color', color: name('color') };
	if (i.kind === 'picture') return { kind: 'picture', family: name('family'), name: name('name') };
	throw new Error('"icon" is not one of the kinds of icon');
}

/** An image's address (a preview image, an icon): '' for none, else http or https. */
function image(o: Fields, key: string): string {
	const v = text(o, key);
	return v === '' ? v : checkUrl(v);
}

/** A web address the app will open: http or https only. */
export function checkUrl(value: string): string {
	let u: URL;
	try {
		u = new URL(value);
	} catch {
		throw new Error(`"${value}" is not a web address.`);
	}
	if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Only http and https addresses can be saved.');
	return value;
}

/** Refuses a record deleted for good that still holds what it said. */
function mustBeErased<R extends { deleted: string | null }>(r: R): R {
	if (r.deleted && JSON.stringify(r) !== JSON.stringify(erased(r))) throw new Error('it is deleted but still holds its contents');
	return r;
}

export function checkFolder(value: unknown, expectedId?: string): FolderRecord {
	const o = fields(value);
	const r: FolderRecord = {
		format: checkFormat(o),
		id: id(o, 'id'),
		name: text(o, 'name'),
		parentId: idOrNull(o, 'parentId'),
		order: number(o, 'order'),
		sort: sort(o),
		icon: folderIcon(o),
		updated: time(o, 'updated'),
		trashed: timeOrNull(o, 'trashed'),
		deleted: timeOrNull(o, 'deleted')
	};
	if (expectedId !== undefined && r.id !== expectedId) throw new Error('its id does not match its file name');
	if (r.deleted) return mustBeErased(r);
	if (r.name.trim() === '') throw new Error('its name is empty');
	if (r.parentId === r.id) throw new Error('it is inside itself');
	return r;
}

export function checkSettings(value: unknown, expectedId?: string): SettingsRecord {
	const o = fields(value);
	if (!FOLDER_SORTS.includes(o.topFolderSort as FolderSort)) throw new Error('"topFolderSort" is not one of the folder sorts');
	const r: SettingsRecord = {
		format: checkFormat(o),
		id: id(o, 'id'),
		topFolderSort: o.topFolderSort as FolderSort,
		updated: time(o, 'updated')
	};
	if (expectedId !== undefined && r.id !== expectedId) throw new Error('its id does not match its file name');
	if (r.id !== SETTINGS_ID) throw new Error(`its id is not "${SETTINGS_ID}"`);
	return r;
}

/** Why a tag name can't be used, or null when it can. The name is checked as given: trim it first. */
export function tagNameProblem(name: string): string | null {
	if (!name) return 'A tag needs a name.';
	if (name.length > MAX_TAG) return `A tag's name can be at most ${MAX_TAG} characters.`;
	if (name.includes(',')) return "A tag's name can't contain a comma.";
	if (name !== name.trim()) return "A tag's name can't start or end with a space.";
	return null;
}

export function checkTag(value: unknown, expectedId?: string): TagRecord {
	const o = fields(value);
	const r: TagRecord = {
		format: checkFormat(o),
		id: id(o, 'id'),
		name: text(o, 'name', MAX_TAG),
		updated: time(o, 'updated'),
		deleted: timeOrNull(o, 'deleted')
	};
	if (expectedId !== undefined && r.id !== expectedId) throw new Error('its id does not match its file name');
	if (r.deleted) return mustBeErased(r);
	const problem = tagNameProblem(r.name);
	if (problem) throw new Error(`its name is not allowed: ${problem}`);
	return r;
}

/** A bookmark's tag marks, keys sorted so equal marks always serialize the same. */
function marks(o: Fields): Record<string, TagMark> {
	const m = fields(o.tags);
	const keys = Object.keys(m).sort();
	if (keys.length > MAX_MARKS) throw new Error(`"tags" has more than ${MAX_MARKS} entries`);
	const out: Record<string, TagMark> = {};
	for (const k of keys) {
		if (!ID.test(k)) throw new Error(`"tags" has an entry that is not a valid id`);
		const e = fields(m[k]);
		if (typeof e.on !== 'boolean') throw new Error(`"tags.${k}.on" is not true or false`);
		out[k] = { on: e.on, at: time(e, 'at') };
	}
	return out;
}

export function checkBookmark(value: unknown, expectedId?: string): BookmarkRecord {
	const o = fields(value);
	if (!o.tags || typeof o.tags !== 'object' || Array.isArray(o.tags)) throw new Error('"tags" is not a set of tags');
	const deleted = timeOrNull(o, 'deleted');
	const r: BookmarkRecord = {
		format: checkFormat(o),
		id: id(o, 'id'),
		// A bookmark deleted for good keeps no address.
		url: deleted ? text(o, 'url') : checkUrl(text(o, 'url')),
		pageTitle: text(o, 'pageTitle'),
		title: text(o, 'title'),
		notes: text(o, 'notes', MAX_NOTES),
		folderId: id(o, 'folderId'),
		tags: marks(o),
		order: number(o, 'order'),
		image: image(o, 'image'),
		icon: image(o, 'icon'),
		created: time(o, 'created'),
		updated: time(o, 'updated'),
		trashed: timeOrNull(o, 'trashed'),
		deleted
	};
	if (expectedId !== undefined && r.id !== expectedId) throw new Error('its id does not match its file name');
	return mustBeErased(r);
}
