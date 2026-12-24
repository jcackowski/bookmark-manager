import { createFolder, createText, findByProperty, readText, trash, updateText, type DriveFile, type Fetch } from '#lib/core/drive.ts';
import type { BackupInfo, BackupStore } from '#lib/core/backup.ts';
import type { RemoteStore } from '#lib/core/sync.ts';

/**
 * The sync file in Google Drive: bookmarks.json inside a "Bookmark Manager" folder, made on the first sync. Both are
 * found by a private property rather than by name or place, so the person can move or rename them.
 */

export const SYNC_FOLDER_NAME = 'Bookmark Manager';
export const SYNC_FILE_NAME = 'bookmarks.json';
export const BACKUP_FOLDER_NAME = 'Backups';

/** Where the files are, for wording. */
export const DRIVE_PLACES = {
	home: 'your Google Drive',
	file: `a "${SYNC_FOLDER_NAME}" folder in your Google Drive`,
	backups: `the "${BACKUP_FOLDER_NAME}" folder inside "${SYNC_FOLDER_NAME}" in your Google Drive`
};

const PROP = 'bookmarkManager';

/** The state of the sync files as Drive lists them: which files, and when each last changed. */
function stampOf(files: DriveFile[]): string {
	return files
		.map((f) => `${f.id}@${f.modifiedTime}`)
		.sort()
		.join(' ');
}

/** The sync folder, made when it's missing. */
async function syncFolder(fetcher: Fetch, t: string): Promise<DriveFile> {
	return (await findByProperty(fetcher, t, PROP, 'folder'))[0] ?? (await createFolder(fetcher, t, SYNC_FOLDER_NAME, { [PROP]: 'folder' }));
}

/**
 * The daily backups: bookmarks-YYYY-MM-DD.json files in a Backups folder inside the sync folder, made on the first
 * backup. Like the sync file, each is found by a private property that also holds its day.
 */
export function driveBackups(fetcher: Fetch, token: () => Promise<string>): BackupStore {
	return {
		async list() {
			const files = await findByProperty(fetcher, await token(), PROP, 'backup', true);
			return files.flatMap((f): BackupInfo[] => {
				const day = f.appProperties?.day;
				return day && /^\d{4}-\d{2}-\d{2}$/.test(day) ? [{ id: f.id, day, modifiedTime: f.modifiedTime }] : [];
			});
		},
		async read(id) {
			return readText(fetcher, await token(), id);
		},
		async create(day, text) {
			const t = await token();
			const folder = (await findByProperty(fetcher, t, PROP, 'backups'))[0] ?? (await createFolder(fetcher, t, BACKUP_FOLDER_NAME, { [PROP]: 'backups' }, (await syncFolder(fetcher, t)).id));
			await createText(fetcher, t, `bookmarks-${day}.json`, folder.id, { [PROP]: 'backup', day }, text);
		},
		async remove(id) {
			await trash(fetcher, await token(), id);
		}
	};
}

export function driveStore(fetcher: Fetch, token: () => Promise<string>): RemoteStore {
	let known: DriveFile[] | null = null;
	let seen: string | null = null;
	/** What this store last wrote, until the next read checks it came back as written. */
	let written: string | null = null;
	return {
		backups: driveBackups(fetcher, token),
		get seen() {
			return seen;
		},
		async stamp() {
			return stampOf(await findByProperty(fetcher, await token(), PROP, 'library'));
		},
		async read() {
			const t = await token();
			known = await findByProperty(fetcher, t, PROP, 'library');
			const texts = await Promise.all(known.map((f) => readText(fetcher, t, f.id)));
			// A read back that isn't what was just written holds another device's write, which this device hasn't merged.
			seen = written === null || (texts.length === 1 && texts[0] === written) ? stampOf(known) : null;
			written = null;
			return texts;
		},
		async write(text) {
			const t = await token();
			const files = known ?? (await findByProperty(fetcher, t, PROP, 'library'));
			const [main, ...extra] = files;
			if (main) {
				await updateText(fetcher, t, main.id, text);
			} else {
				const folder = await syncFolder(fetcher, t);
				known = [await createText(fetcher, t, SYNC_FILE_NAME, folder.id, { [PROP]: 'library' }, text)];
			}
			// Copies made by two devices' first syncs at once: their records were merged into this write.
			for (const f of extra) await trash(fetcher, t, f.id);
			if (main) known = [main];
			written = text;
		}
	};
}
