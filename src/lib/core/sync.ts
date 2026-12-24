import { applyChange, bookmarkInTrash, folderInTrash, type Change, type Library } from '#lib/core/library.ts';
import { saveChange, loadLibrary, type Coordinator } from '#lib/core/store.ts';
import { EXPORT_APP, readExport, type ExportFile } from '#lib/core/transfer.ts';
import { withMergedTags } from '#lib/core/tags.ts';
import { FORMAT, type BookmarkRecord, type FolderRecord, type SettingsRecord, type TagRecord } from '#lib/core/types.ts';
import { FileChanged } from '#lib/core/remote-error.ts';
import type { Folder } from '#lib/core/folder.ts';
import type { BackupStore } from '#lib/core/backup.ts';

/**
 * Sync with one shared file in cloud storage: the whole library in the bookmarks.json format, deleted records
 * included so deletions reach other devices. Each pass reads the file, merges record by record (the newer `updated`
 * wins, but a bookmark's tags merge tag by tag), saves what's new here, and writes the file back if this device had
 * anything it lacked.
 *
 * There's no lock. A write the service refuses because the file changed is merged again. After writing, the pass reads
 * the file again; if another device wrote in between, it merges again. Nothing can be lost for good either way: every device keeps its own changes locally and sends whatever the
 * file is missing on its next pass.
 */

/** The cloud file as a store: every copy found (normally one), and a write that replaces them all with one. */
export interface RemoteStore {
	read(): Promise<string[]>;
	/** Throws FileChanged where the service can tell that the file changed since the last `read`. */
	write(text: string): Promise<void>;
	/**
	 * A short mark of the cloud file's state, found without downloading it, that changes whenever the file does.
	 * Absent where the store can't tell cheaply.
	 */
	stamp?(): Promise<string>;
	/**
	 * The mark of what the last `read` returned, or null when that isn't known to be what this device holds (a read
	 * back that differs from the write before it). After a sync it says which state of the file the device has merged.
	 */
	readonly seen?: string | null;
	/** Where daily backups are kept beside the file; absent where the store has none. */
	readonly backups?: BackupStore;
}

export interface SyncResult {
	/** Records taken from the cloud file into this device. */
	pulled: number;
	/** Records this device had that the file lacked. */
	pushed: number;
	/** Entries in the file that couldn't be read, left out. */
	invalid: number;
}

type AnyRecord = FolderRecord | BookmarkRecord | TagRecord | SettingsRecord;

/** A sync holds back when it would take away at least this many of the bookmarks here... */
export const REMOVAL_MIN = 25;
/** ...that are also at least this share of them. */
export const REMOVAL_SHARE = 0.2;

/**
 * A sync that would delete or move to Trash a large part of the bookmarks here, held back before anything was saved
 * on either side. It may be a mistake on another device or a fault; the person decides. `keep` is what this device
 * had of the folders and bookmarks taken away, to bring them back with.
 */
export class LargeRemoval extends Error {
	constructor(
		readonly removed: number,
		readonly total: number,
		readonly keep: Change
	) {
		super(`Another device deleted or moved to Trash ${removed} of the ${total} bookmarks here.`);
		this.name = 'LargeRemoval';
	}
}

export interface SyncOptions {
	/** Let a large removal through: the person has seen it and accepts it. */
	allowRemovals?: boolean;
}

/** Whether taking away `removed` of `total` bookmarks is large enough to ask first. */
export function isLargeRemoval(removed: number, total: number): boolean {
	return removed >= REMOVAL_MIN && removed >= total * REMOVAL_SHARE;
}

const liveBookmark = (lib: Library, b: BookmarkRecord) => !b.deleted && !bookmarkInTrash(lib, b);

/**
 * The bookmarks live in `before` that aren't in `after`, the total live in `before`, and what `before` had of the
 * records whose change took them away: bookmarks deleted or trashed, and folders deleted or trashed.
 */
export function removals(before: Library, after: Library): { removed: number; total: number; keep: Change } {
	let removed = 0;
	let total = 0;
	for (const b of before.bookmarks.values()) {
		if (!liveBookmark(before, b)) continue;
		total++;
		const now = after.bookmarks.get(b.id);
		if (now && !liveBookmark(after, now)) removed++;
	}
	const gone = <R extends FolderRecord | BookmarkRecord>(mine: R, theirs: R | undefined) => !mine.deleted && !mine.trashed && !!theirs && (!!theirs.deleted || !!theirs.trashed);
	const folders = [...before.folders.values()].filter((f) => !folderInTrash(before, f.id) && gone(f, after.folders.get(f.id)));
	const bookmarks = [...before.bookmarks.values()].filter((b) => liveBookmark(before, b) && gone(b, after.bookmarks.get(b.id)));
	return { removed, total, keep: { folders, bookmarks } };
}

/** The records in `keep` as live again, stamped `now` so they win over the removal on every device. */
export function keepRemoved(keep: Change, now: string): Change {
	return {
		folders: keep.folders.map((f) => ({ ...f, trashed: null, deleted: null, updated: now })),
		bookmarks: keep.bookmarks.map((b) => ({ ...b, trashed: null, deleted: null, updated: now }))
	};
}

/** Every record, deleted ones included, sorted by id so the file changes only where records do. */
export function snapshot(lib: Library, now: string): ExportFile {
	const byId = <R extends AnyRecord>(m: ReadonlyMap<string, R>) => [...m.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
	return { app: EXPORT_APP, format: FORMAT, exported: now, folders: byId(lib.folders), bookmarks: byId(lib.bookmarks), tags: byId(lib.tags), settings: byId(lib.settings) };
}

/**
 * Which of two copies of a record to keep: the newer `updated`; on a tie, the larger serialization, so every device
 * picks the same one. Identical copies keep `b`.
 */
export function newer<R extends AnyRecord>(a: R, b: R): R {
	if (a.updated !== b.updated) return a.updated > b.updated ? a : b;
	const ja = JSON.stringify(a);
	const jb = JSON.stringify(b);
	return ja > jb ? a : b;
}

const isBookmark = (r: AnyRecord): r is BookmarkRecord => 'url' in r;

/**
 * Two copies of a record as one: the newer (see `newer`), and for a bookmark, both copies' tags merged tag by tag.
 * The same whichever way round.
 */
export function mergeRecord<R extends AnyRecord>(a: R, b: R): R {
	const keep = newer(a, b);
	if (!isBookmark(keep)) return keep;
	return withMergedTags(keep, (keep === a ? b : a) as BookmarkRecord) as R;
}

const same = (a: AnyRecord, b: AnyRecord) => JSON.stringify(a) === JSON.stringify(b);

/**
 * Merges the cloud's records with this device's. `toLocal` holds what this device should save; `merged` is the
 * library both should end up with; `remoteStale` says whether the file lacks anything in it.
 */
export function merge(local: Library, remote: Change): { toLocal: Required<Change>; merged: Library; remoteStale: boolean } {
	const toLocal = { folders: [] as FolderRecord[], bookmarks: [] as BookmarkRecord[], tags: [] as TagRecord[], settings: [] as SettingsRecord[] };
	let remoteStale = false;
	const one = <R extends AnyRecord>(localMap: ReadonlyMap<string, R>, remoteList: R[], out: R[]) => {
		const remoteMap = new Map<string, R>();
		for (const r of remoteList) {
			const seen = remoteMap.get(r.id);
			remoteMap.set(r.id, seen ? mergeRecord(seen, r) : r);
		}
		for (const [id, r] of remoteMap) {
			const mine = localMap.get(id);
			const keep = mine ? mergeRecord(mine, r) : r;
			if (!mine || !same(keep, mine)) out.push(keep);
			if (!same(keep, r)) remoteStale = true;
		}
		for (const id of localMap.keys()) if (!remoteMap.has(id)) remoteStale = true;
	};
	one(local.folders, remote.folders, toLocal.folders);
	one(local.bookmarks, remote.bookmarks, toLocal.bookmarks);
	one(local.tags, remote.tags ?? [], toLocal.tags);
	one(local.settings, remote.settings ?? [], toLocal.settings);
	return { toLocal, merged: applyChange(local, toLocal), remoteStale };
}

const KEPT_CHANGING = 'Another device kept changing the bookmarks file during sync. Try again in a moment.';

/**
 * One sync pass, retried when another device writes the file during it. Throws LargeRemoval, having saved nothing,
 * when the cloud file would take away a large part of the bookmarks here, unless `options.allowRemovals`.
 */
export async function syncOnce(folder: Folder, coordinator: Coordinator, remote: RemoteStore, now: () => string, options: SyncOptions = {}, attempts = 3): Promise<SyncResult> {
	const result: SyncResult = { pulled: 0, pushed: 0, invalid: 0 };
	for (let attempt = 1; ; attempt++) {
		const { library } = await loadLibrary(folder);
		const copies = await remote.read();
		const remoteChange = { folders: [] as FolderRecord[], bookmarks: [] as BookmarkRecord[], tags: [] as TagRecord[], settings: [] as SettingsRecord[] };
		result.invalid = 0;
		// A file in an older format is written again in the current one, even when its records already agree: an
		// upgrade can change what a record holds (format 6 erased what tombstones said).
		let outdated = false;
		for (const text of copies) {
			const { change, invalid, format } = readExport(text);
			if (format < FORMAT) outdated = true;
			remoteChange.folders.push(...change.folders);
			remoteChange.bookmarks.push(...change.bookmarks);
			remoteChange.tags.push(...(change.tags ?? []));
			remoteChange.settings.push(...(change.settings ?? []));
			result.invalid += invalid;
		}
		const { toLocal, merged, remoteStale } = merge(library, remoteChange);
		if (!options.allowRemovals) {
			const { removed, total, keep } = removals(library, merged);
			if (isLargeRemoval(removed, total)) throw new LargeRemoval(removed, total, keep);
		}
		const pulled = toLocal.folders.length + toLocal.bookmarks.length + toLocal.tags.length + toLocal.settings.length;
		if (pulled) {
			await saveChange(folder, coordinator, toLocal);
			result.pulled += pulled;
		}
		if (!remoteStale && !outdated && copies.length === 1) return result;
		const file = snapshot(merged, now());
		try {
			await remote.write(`${JSON.stringify(file, null, 1)}\n`);
		} catch (e) {
			if (!(e instanceof FileChanged)) throw e;
			if (attempt >= attempts) throw new Error(KEPT_CHANGING);
			continue;
		}
		result.pushed = countDifferent(remoteChange, merged);
		// Read it back: if another device wrote in between, its records may be missing from what's there now.
		const after = await remote.read();
		if (after.length === 1 && holdsAll(after[0]!, merged)) return result;
		if (attempt >= attempts) throw new Error(KEPT_CHANGING);
	}
}

/** How many of the merged records the cloud file didn't have in that form. */
function countDifferent(remote: Change, merged: Library): number {
	const count = <R extends AnyRecord>(list: R[], mine: ReadonlyMap<string, R>) => {
		const had = new Map(list.map((r) => [r.id, JSON.stringify(r)]));
		let n = 0;
		for (const r of mine.values()) if (had.get(r.id) !== JSON.stringify(r)) n++;
		return n;
	};
	return (
		count(remote.folders, merged.folders) + count(remote.bookmarks, merged.bookmarks) + count(remote.tags ?? [], merged.tags) + count(remote.settings ?? [], merged.settings)
	);
}

/** Whether a file holds every merged record, as it is here or merged into something newer. */
function holdsAll(text: string, merged: Library): boolean {
	let change: Change;
	try {
		change = readExport(text).change;
	} catch {
		return false;
	}
	const has = <R extends AnyRecord>(list: R[], mine: ReadonlyMap<string, R>) => {
		const there = new Map(list.map((r) => [r.id, r]));
		for (const r of mine.values()) {
			const t = there.get(r.id);
			if (!t || !same(mergeRecord(t, r), t)) return false;
		}
		return true;
	};
	return has(change.folders, merged.folders) && has(change.bookmarks, merged.bookmarks) && has(change.tags ?? [], merged.tags) && has(change.settings ?? [], merged.settings);
}
