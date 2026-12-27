import type { BackupInfo, BackupStore } from '#lib/core/backup.ts';
import { readText, type Folder } from '#lib/core/folder.ts';

/**
 * Daily backups in a folder the person chose. Each copy of the app (a browser profile, or the extension beside the web
 * app) has an id of its own in its files' names, so copies sharing a folder each keep their own days and never skip
 * for, or clear away, one another's. Any other file in the folder is left alone.
 */

/** A backup in the folder: which copy of the app made it, and whether that's this one. Its `id` is the file's name. */
export interface FolderBackupInfo extends BackupInfo {
	copy: string;
	mine: boolean;
}

export interface FolderBackupStore extends BackupStore {
	/** Every copy's backups, newest first, to restore from. `list` has only this copy's. */
	listAll(): Promise<FolderBackupInfo[]>;
}

const NAME = /^bookmarks-(\d{4}-\d{2}-\d{2})-([0-9a-f]{4})\.json$/;

export const backupFileName = (day: string, copy: string) => `bookmarks-${day}-${copy}.json`;

/** An id for this copy of the app: four hex digits. */
export function newCopyId(): string {
	return (crypto.getRandomValues(new Uint16Array(1))[0] ?? 0).toString(16).padStart(4, '0');
}

function parseName(name: string): { day: string; copy: string } | null {
	const [, day, copy] = NAME.exec(name) ?? [];
	return day && copy && !Number.isNaN(Date.parse(`${day}T00:00:00.000Z`)) ? { day, copy } : null;
}

export function folderBackups(folder: Folder, copy: string): FolderBackupStore {
	/** The backup files, and whether each is empty: what's left when a page closes before a write finishes. */
	async function files(): Promise<(FolderBackupInfo & { empty: boolean })[]> {
		const found = (await folder.list('', { modified: true })).flatMap((e) => {
			const parts = e.kind === 'file' ? parseName(e.name) : null;
			return parts ? [{ id: e.name, ...parts, mine: parts.copy === copy, modifiedTime: new Date(e.modified ?? 0).toISOString() }] : [];
		});
		return Promise.all(found.map(async (f) => ({ ...f, empty: !(await folder.size(f.id)) })));
	}

	async function listAll(): Promise<FolderBackupInfo[]> {
		return (await files())
			.filter((f) => !f.empty)
			.map(({ empty: _, ...f }) => f)
			.sort((a, b) => b.day.localeCompare(a.day) || b.modifiedTime.localeCompare(a.modifiedTime));
	}

	async function clearEmpty(): Promise<void> {
		for (const f of await files()) if (f.mine && f.empty) await folder.remove(f.id);
	}

	return {
		listAll,
		list: async () => (await listAll()).filter((f) => f.mine),
		async read(id) {
			if (!parseName(id)) throw new Error(`${id} isn't a backup.`);
			const text = await readText(folder, id);
			if (text === null) throw new Error(`${id} isn't in the folder any more.`);
			return text;
		},
		async create(day, text) {
			await clearEmpty();
			try {
				await folder.write(backupFileName(day, copy), text);
			} catch (e) {
				await clearEmpty().catch(() => {});
				throw e;
			}
		},
		async remove(id) {
			if (parseName(id)?.copy !== copy) throw new Error(`${id} isn't one of this copy's backups.`);
			await folder.remove(id);
		}
	};
}
