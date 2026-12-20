import type { Change, Library } from '#lib/core/library.ts';
import { snapshot } from '#lib/core/sync.ts';
import { tagKey } from '#lib/core/tags.ts';
import type { BookmarkRecord, FolderRecord, SettingsRecord, TagRecord } from '#lib/core/types.ts';
import { checkBookmark, checkFolder, checkSettings, checkTag } from '#lib/core/validate.ts';

/**
 * Daily backups of the library beside the sync file: one copy a day, in the bookmarks.json format, written by the
 * first device to sync that day. The newest DAILY days are kept, and the newest copy of each of the WEEKLY weeks
 * before them, so a mistake that reached every device can still be undone weeks later.
 */

export const DAILY = 7;
export const WEEKLY = 4;

/** One backup in cloud storage. `day` is its UTC date, YYYY-MM-DD. */
export interface BackupInfo {
	id: string;
	day: string;
	modifiedTime: string;
}

/** Where backups are kept: the cloud side of `backUpDaily`. */
export interface BackupStore {
	list(): Promise<BackupInfo[]>;
	read(id: string): Promise<string>;
	create(day: string, text: string): Promise<void>;
	/** Takes a backup away (to the service's own trash, where it has one). */
	remove(id: string): Promise<void>;
}

/** The UTC date of a time, YYYY-MM-DD. */
export const dayOf = (iso: string) => iso.slice(0, 10);

/** The Monday that starts the week a day is in, YYYY-MM-DD. */
function weekOf(day: string): string {
	const d = new Date(`${day}T00:00:00.000Z`);
	d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7));
	return dayOf(d.toISOString());
}

/**
 * The backups to keep: the newest of each day, for the newest DAILY days, then the newest of each week for the WEEKLY
 * weeks before those. Newest first.
 */
export function backupsToKeep(list: readonly BackupInfo[]): BackupInfo[] {
	const sorted = [...list].sort((a, b) => b.day.localeCompare(a.day) || b.modifiedTime.localeCompare(a.modifiedTime));
	const keep: BackupInfo[] = [];
	const days = new Set<string>();
	const weeks = new Set<string>();
	for (const b of sorted) {
		if (days.has(b.day)) continue;
		days.add(b.day);
		if (days.size <= DAILY) {
			keep.push(b);
			continue;
		}
		const week = weekOf(b.day);
		if (weeks.has(week) || weeks.size >= WEEKLY) continue;
		// A week the daily copies already reach needs no weekly copy as well.
		if (keep.some((k) => weekOf(k.day) === week)) continue;
		weeks.add(week);
		keep.push(b);
	}
	return keep;
}

/**
 * Makes today's backup unless one exists, then removes the backups no longer kept. `last` is the day this device last
 * knew of a backup; when it's today, nothing is asked of the cloud. Returns the day of the newest backup.
 */
export async function backUpDaily(store: BackupStore, lib: Library, now: string, last: string | null): Promise<string> {
	const today = dayOf(now);
	if (last === today) return today;
	let list = await store.list();
	if (!list.some((b) => b.day === today)) {
		await store.create(today, `${JSON.stringify(snapshot(lib, now), null, 1)}\n`);
		list = await store.list();
	}
	const kept = new Set(backupsToKeep(list).map((b) => b.id));
	for (const b of list) if (!kept.has(b.id)) await store.remove(b.id);
	return today;
}

type Kept = FolderRecord | BookmarkRecord | TagRecord | SettingsRecord;

/** A record without its change time, and a bookmark's tags without theirs: what it says, for comparing. */
function content(r: Kept): string {
	const { updated: _, ...rest } = r;
	if (!('url' in rest)) return JSON.stringify(rest);
	const tags = Object.fromEntries(Object.entries(rest.tags).map(([id, m]) => [id, m.on]));
	return JSON.stringify({ ...rest, tags });
}

/**
 * Puts the library back as a backup has it: every folder, bookmark, tag and setting that is live in the backup and
 * differs here (deleted, in Trash, missing or changed since) comes back as it was, stamped `now` so it wins on every
 * device. What was added since stays, and so does whatever the backup has as deleted. A tag whose name another live
 * tag has taken since stays as it is here.
 */
export function restoreBackup(lib: Library, backup: Change, now: string): Change {
	const out = { folders: [] as FolderRecord[], bookmarks: [] as BookmarkRecord[], tags: [] as TagRecord[], settings: [] as SettingsRecord[] };
	const changed = <R extends Kept>(here: ReadonlyMap<string, R>, r: R) => {
		if ('deleted' in r && r.deleted) return false;
		const mine = here.get(r.id);
		return !mine || content(mine) !== content(r);
	};
	for (const f of backup.folders) if (changed(lib.folders, f)) out.folders.push(checkFolder({ ...f, updated: now }));
	for (const b of backup.bookmarks) {
		if (!changed(lib.bookmarks, b)) continue;
		// Its tags as the backup has them, stamped now too, so tags put on or off since don't win tag by tag.
		const tags = Object.fromEntries(Object.entries(b.tags).map(([id, m]) => [id, { on: m.on, at: now }]));
		out.bookmarks.push(checkBookmark({ ...b, tags, updated: now }));
	}
	const taken = new Map([...lib.tags.values()].filter((t) => !t.deleted).map((t) => [tagKey(t.name), t.id]));
	for (const t of backup.tags ?? []) {
		if (!changed(lib.tags, t)) continue;
		const holder = taken.get(tagKey(t.name));
		if (holder && holder !== t.id) continue;
		out.tags.push(checkTag({ ...t, updated: now }));
	}
	for (const s of backup.settings ?? []) if (changed(lib.settings, s)) out.settings.push(checkSettings({ ...s, updated: now }));
	return out;
}
