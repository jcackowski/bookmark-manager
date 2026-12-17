import { FORMAT, type BookmarkRecord, type FolderRecord } from '#lib/core/types.ts';

/**
 * One check per stored record type, run on every read and before every write. Each returns the value with exactly
 * the fields of its type, or throws an Error saying what is wrong with it.
 */

type Fields = Record<string, unknown>;

export const ID = /^[a-z0-9-]{1,64}$/;

/** The longest name, title or address kept; longer values are refused rather than cut. */
export const MAX_TEXT = 2000;
export const MAX_DESCRIPTION = 10_000;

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

/** A web address the app will open: http or https only. */
export function checkUrl(value: string): string {
	let u: URL;
	try {
		u = new URL(value);
	} catch {
		throw new Error(`"${value}" is not a web address`);
	}
	if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('only http and https addresses can be saved');
	return value;
}

export function checkFolder(value: unknown, expectedId?: string): FolderRecord {
	const o = fields(value);
	const r: FolderRecord = {
		format: checkFormat(o),
		id: id(o, 'id'),
		name: text(o, 'name'),
		parentId: idOrNull(o, 'parentId'),
		order: typeof o.order === 'number' && Number.isFinite(o.order) ? o.order : badOrder(),
		updated: time(o, 'updated'),
		deleted: timeOrNull(o, 'deleted')
	};
	if (expectedId !== undefined && r.id !== expectedId) throw new Error('its id does not match its file name');
	if (r.name.trim() === '') throw new Error('its name is empty');
	if (r.parentId === r.id) throw new Error('it is inside itself');
	return r;
}

function badOrder(): never {
	throw new Error('"order" is missing or not a number');
}

export function checkBookmark(value: unknown, expectedId?: string): BookmarkRecord {
	const o = fields(value);
	if (!Array.isArray(o.tags)) throw new Error('"tags" is not a list');
	const r: BookmarkRecord = {
		format: checkFormat(o),
		id: id(o, 'id'),
		url: checkUrl(text(o, 'url')),
		pageTitle: text(o, 'pageTitle'),
		title: text(o, 'title'),
		description: text(o, 'description', MAX_DESCRIPTION),
		folderId: id(o, 'folderId'),
		tags: o.tags.map((t, i) => id({ [`tags[${i}]`]: t }, `tags[${i}]`)),
		created: time(o, 'created'),
		updated: time(o, 'updated'),
		deleted: timeOrNull(o, 'deleted')
	};
	if (expectedId !== undefined && r.id !== expectedId) throw new Error('its id does not match its file name');
	return r;
}
