import { createFolder, createText, findByProperty, readText, trash, updateText, type DriveFile, type Fetch } from '#lib/core/drive.ts';
import type { RemoteStore } from '#lib/core/sync.ts';

/**
 * The sync file in Google Drive: bookmarks.json inside a "Bookmark Manager" folder, made on the first sync. Both are
 * found by a private property rather than by name or place, so the person can move or rename them.
 */

export const SYNC_FOLDER_NAME = 'Bookmark Manager';
export const SYNC_FILE_NAME = 'bookmarks.json';
const PROP = 'bookmarkManager';

/** The state of the sync files as Drive lists them: which files, and when each last changed. */
function stampOf(files: DriveFile[]): string {
	return files
		.map((f) => `${f.id}@${f.modifiedTime}`)
		.sort()
		.join(' ');
}

export function driveStore(fetcher: Fetch, token: () => Promise<string>): RemoteStore {
	let known: DriveFile[] | null = null;
	let seen: string | null = null;
	/** What this store last wrote, until the next read checks it came back as written. */
	let written: string | null = null;
	return {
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
				const folder = (await findByProperty(fetcher, t, PROP, 'folder'))[0] ?? (await createFolder(fetcher, t, SYNC_FOLDER_NAME, { [PROP]: 'folder' }));
				known = [await createText(fetcher, t, SYNC_FILE_NAME, folder.id, { [PROP]: 'library' }, text)];
			}
			// Copies made by two devices' first syncs at once: their records were merged into this write.
			for (const f of extra) await trash(fetcher, t, f.id);
			if (main) known = [main];
			written = text;
		}
	};
}
