import type { BackupInfo, BackupStore } from '#lib/core/backup.ts';
import { FileChanged, RemoteError } from '#lib/core/remote-error.ts';
import type { RemoteStore } from '#lib/core/sync.ts';
import type { Dav } from '#lib/core/webdav.ts';

/** The sync file and the daily backups in a WebDAV folder: bookmarks.json, and a Backups folder beside it. */

export const DAV_FILE = 'bookmarks.json';
export const DAV_BACKUPS = 'Backups';

/** Where the files are, for wording: on the server at `url`, or on any server before one is connected. */
export function webdavPlaces(url: string | null) {
	const home = url ? `your WebDAV folder on ${new URL(url).host}` : 'a folder on a server you use, such as Nextcloud';
	return { home, file: home, backups: `the "${DAV_BACKUPS}" folder in ${home}` };
}

const backupName = (day: string) => `bookmarks-${day}.json`;
const BACKUP = /^bookmarks-(\d{4}-\d{2}-\d{2})\.json$/;

export function webdavBackups(dav: Dav): BackupStore {
	const path = (id: string) => `${DAV_BACKUPS}/${id}`;
	return {
		async list() {
			return ((await dav.list(`${DAV_BACKUPS}/`)) ?? []).flatMap((e): BackupInfo[] => {
				const day = e.folder ? undefined : BACKUP.exec(e.name)?.[1];
				return day ? [{ id: e.name, day, modifiedTime: e.modified ?? `${day}T00:00:00.000Z` }] : [];
			});
		},
		async read(id) {
			const text = await dav.get(path(id));
			if (text === null) throw new Error("That backup isn't on the server any more.");
			return text;
		},
		async create(day, text) {
			await dav.makeFolder(`${DAV_BACKUPS}/`);
			// Refused when another device made today's backup meanwhile, which does as well.
			await dav.put(path(backupName(day)), text, 'absent');
		},
		remove: (id) => dav.remove(path(id))
	};
}

/** Only a strong ETag can guard a write: servers must not match a weak one (RFC 9110, If-Match). */
const guards = (etag: string) => !etag.startsWith('W/');

/**
 * The sync file as a store. The file's ETag is asked for before the file itself, and never taken from the file's own
 * answer: servers change it there when they compress, and web pages often can't see it. Asked first, it can only be
 * older than what was read, so a change in between makes the next write refused rather than lost.
 */
export function webdavStore(dav: Dav): RemoteStore {
	/** The file as last read: null when it wasn't there, undefined before any read. */
	let known: { etag: string | null } | null | undefined;
	let seen: string | null = null;
	/** What this store last wrote, until the next read checks it came back as written. */
	let written: string | null = null;
	const look = async () => {
		const found = await dav.find(DAV_FILE);
		return found && { etag: found.etag };
	};
	return {
		backups: webdavBackups(dav),
		get seen() {
			return seen;
		},
		/** '' with no file, or where the server gives no ETag; that's never `seen`, so a sync follows. */
		stamp: async () => (await look())?.etag ?? '',
		async read() {
			known = await look();
			const text = known && (await dav.get(DAV_FILE));
			if (text === null) known = null;
			// A read back that isn't what was just written holds another device's write, which this device hasn't merged.
			seen = text !== null && (written === null || text === written) ? (known?.etag ?? null) : null;
			written = null;
			return text === null ? [] : [text];
		},
		async write(text) {
			if (known === undefined) known = await look();
			const saved = await dav.put(DAV_FILE, text, known === null ? 'absent' : known.etag && guards(known.etag) ? { etag: known.etag } : 'always');
			if (!saved) throw new FileChanged();
			written = text;
			// The new ETag comes with the read back.
			known = undefined;
		}
	};
}

/**
 * Checks that the folder can be listed, written, read and cleared, with a small file it takes away again. Throws,
 * saying what's wrong, when it can't. `mark` goes in the file and its name, so two devices don't meet.
 */
export async function checkFolder(dav: Dav, mark: string): Promise<void> {
	const folder = await dav.find('');
	if (!folder) throw new Error("There's no folder at that address. Make it on the server first, or check the address.");
	if (!folder.folder) throw new Error('That address is a file. Enter the address of a folder.');
	const file = `bookmark-manager-test-${mark}.txt`;
	try {
		await dav.put(file, mark, 'always');
	} catch (e) {
		if (e instanceof RemoteError && (e.status === 403 || e.status === 405)) throw new Error('This folder can be read, but not changed. Choose one you can save files in.');
		throw e;
	}
	let back: string | null;
	try {
		back = await dav.get(file);
	} finally {
		await dav.remove(file).catch((e: unknown) => {
			throw new Error(`Files in this folder can't be deleted, which old backups need. A small test file, ${file}, was left there. (${(e as Error).message})`);
		});
	}
	if (back?.trim() !== mark) throw new Error("A test file didn't come back from the server as it was saved, so this folder can't be used.");
}
