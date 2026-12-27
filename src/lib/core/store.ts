import { readText, type Folder } from '#lib/core/folder.ts';
import { applyChange, type Change, type Library } from '#lib/core/library.ts';
import { withMergedTags } from '#lib/core/tags.ts';
import { FORMAT, RECORD_DIRS, recordPath, type BookmarkRecord, type FolderRecord, type RecordKind, type SettingsRecord, type TagRecord } from '#lib/core/types.ts';
import { upgradeBookmark, upgradeFolder, upgradeSettings, upgradeTag } from '#lib/core/upgrade.ts';
import { checkBookmark, checkFolder, checkSettings, checkTag, ID } from '#lib/core/validate.ts';

/**
 * Reads and saves records in the bookmarks folder. Several pages may use the folder at once (the extension's side
 * panel and manager tab, or several web-app tabs), so each save runs inside a short exclusive lock and then tells
 * the other pages which records changed. When two pages save the same record, the newest `updated` wins, except that
 * a bookmark's tags merge tag by tag.
 */

export interface RecordRef {
	kind: RecordKind;
	id: string;
}

/** How pages sharing one bookmarks folder take turns and hear about each other's saves. */
export interface Coordinator {
	/** Runs the task while no other page runs one. */
	exclusive<T>(task: () => Promise<T>): Promise<T>;
	/** Tells the other pages these records changed. A page doesn't hear its own announcements. */
	announce(refs: RecordRef[]): void;
	/** Calls `onChange` when another page saved records; returns a function that stops listening. */
	listen(onChange: (refs: RecordRef[]) => void): () => void;
}

/** A record file that couldn't be read, and why. */
export interface Unreadable {
	path: string;
	reason: string;
}

type StoredRecord = FolderRecord | BookmarkRecord | TagRecord | SettingsRecord;

/** A stored record in the current format and checked, or an Error saying why it can't be read. */
function check(kind: RecordKind, value: unknown, id: string): StoredRecord {
	if (kind === 'folder') return checkFolder(upgradeFolder(value), id);
	if (kind === 'bookmark') return checkBookmark(upgradeBookmark(value), id);
	if (kind === 'tag') return checkTag(upgradeTag(value), id);
	return checkSettings(upgradeSettings(value), id);
}

/** A record as stored, checked and in the current format, and whether the file holds an older format. */
async function readStored(folder: Folder, ref: RecordRef): Promise<{ record: StoredRecord; outdated: boolean } | null> {
	const text = await readText(folder, recordPath(ref.kind, ref.id));
	if (text === null) return null;
	const raw = JSON.parse(text) as { format?: unknown };
	return { record: check(ref.kind, raw, ref.id), outdated: typeof raw?.format === 'number' && raw.format < FORMAT };
}

async function readChecked(folder: Folder, ref: RecordRef): Promise<StoredRecord | null> {
	return (await readStored(folder, ref))?.record ?? null;
}

/** One record as it is in the folder; null when it isn't there or can't be read. */
export async function readRecord(folder: Folder, ref: RecordRef): Promise<StoredRecord | null> {
	try {
		return await readChecked(folder, ref);
	} catch {
		return null;
	}
}

/**
 * Every record in the folder. Files that fail their check are left where they are and listed; `outdated` lists the
 * records whose files hold an older format (read upgraded), for `rewriteOutdated`.
 */
export async function loadLibrary(folder: Folder): Promise<{ library: Library; unreadable: Unreadable[]; outdated: RecordRef[] }> {
	const folders = new Map<string, FolderRecord>();
	const bookmarks = new Map<string, BookmarkRecord>();
	const tags = new Map<string, TagRecord>();
	const settings = new Map<string, SettingsRecord>();
	const unreadable: Unreadable[] = [];
	const outdated: RecordRef[] = [];
	for (const kind of ['folder', 'bookmark', 'tag', 'settings'] as const) {
		const dir = RECORD_DIRS[kind];
		const entries = await folder.list(dir);
		await Promise.all(
			entries.map(async (e) => {
				const id = e.name.replace(/\.json$/, '');
				const path = `${dir}/${e.name}`;
				if (e.kind !== 'file' || !e.name.endsWith('.json') || !ID.test(id)) return;
				try {
					const stored = await readStored(folder, { kind, id });
					if (!stored) return;
					const r = stored.record;
					if (stored.outdated) outdated.push({ kind, id });
					if (kind === 'folder') folders.set(id, r as FolderRecord);
					else if (kind === 'bookmark') bookmarks.set(id, r as BookmarkRecord);
					else if (kind === 'tag') tags.set(id, r as TagRecord);
					else settings.set(id, r as SettingsRecord);
				} catch (err) {
					unreadable.push({ path, reason: (err as Error).message });
				}
			})
		);
	}
	unreadable.sort((a, b) => a.path.localeCompare(b.path));
	return { library: { folders, bookmarks, tags, settings }, unreadable, outdated };
}

/**
 * Writes these records again in the current format, each read afresh inside the lock so a newer save by another page
 * is never overwritten. An upgrade can change what a record holds (format 6 erased what tombstones said), so the old
 * file mustn't stay behind.
 */
export async function rewriteOutdated(folder: Folder, coordinator: Coordinator, refs: readonly RecordRef[]): Promise<void> {
	if (!refs.length) return;
	await coordinator.exclusive(async () => {
		for (const ref of refs) {
			try {
				const stored = await readStored(folder, ref);
				if (stored?.outdated) await folder.write(recordPath(ref.kind, ref.id), JSON.stringify(stored.record, null, 2));
			} catch {
				// Unreadable now: loading lists it, and it's left as it is.
			}
		}
	});
}

/** One record from the copy held and one coming in: the later, the one coming in on a tie, with a bookmark's tags merged tag by tag. */
function later<R extends StoredRecord>(held: R, incoming: R): R {
	const [keep, other] = held.updated > incoming.updated ? [held, incoming] : [incoming, held];
	return ('url' in keep ? withMergedTags(keep, other as BookmarkRecord) : keep) as R;
}

/**
 * The library with records read from the folder taken in. A record changed here since it was read stays as it is here,
 * and so does one saved since.
 */
export function takeIn(lib: Library, read: Change): Library {
	const against = <R extends StoredRecord>(held: ReadonlyMap<string, R>, records: readonly R[] = []) =>
		records.map((r) => {
			const mine = held.get(r.id);
			return mine ? later(mine, r) : r;
		});
	return applyChange(lib, { folders: against(lib.folders, read.folders), bookmarks: against(lib.bookmarks, read.bookmarks), tags: against(lib.tags, read.tags), settings: against(lib.settings, read.settings) });
}

/**
 * Saves a change and tells the other pages. A record already in the folder with a newer `updated` (another page
 * saved it meanwhile) is kept instead; either way a bookmark keeps both copies' tags, merged tag by tag. Returns the
 * records as they now are in the folder.
 */
export async function saveChange(folder: Folder, coordinator: Coordinator, change: Change): Promise<Change> {
	const saved = await coordinator.exclusive(async () => {
		const out = { folders: [] as FolderRecord[], bookmarks: [] as BookmarkRecord[], tags: [] as TagRecord[], settings: [] as SettingsRecord[] };
		const one = async <R extends StoredRecord>(kind: RecordKind, r: R): Promise<R> => {
			const valid = check(kind, r, r.id) as R;
			const existing = (await readRecord(folder, { kind, id: r.id })) as R | null;
			if (!existing) {
				await folder.write(recordPath(kind, r.id), JSON.stringify(valid, null, 2));
				return valid;
			}
			const result = later(existing, valid);
			if (JSON.stringify(result) === JSON.stringify(existing)) return existing;
			await folder.write(recordPath(kind, r.id), JSON.stringify(result, null, 2));
			return result;
		};
		for (const f of change.folders) out.folders.push(await one('folder', f));
		for (const b of change.bookmarks) out.bookmarks.push(await one('bookmark', b));
		for (const t of change.tags ?? []) out.tags.push(await one('tag', t));
		for (const s of change.settings ?? []) out.settings.push(await one('settings', s));
		return out;
	});
	const refs: RecordRef[] = [
		...saved.folders.map((f) => ({ kind: 'folder' as const, id: f.id })),
		...saved.bookmarks.map((b) => ({ kind: 'bookmark' as const, id: b.id })),
		...(saved.tags ?? []).map((t) => ({ kind: 'tag' as const, id: t.id })),
		...(saved.settings ?? []).map((s) => ({ kind: 'settings' as const, id: s.id }))
	];
	if (refs.length) coordinator.announce(refs);
	return saved;
}
