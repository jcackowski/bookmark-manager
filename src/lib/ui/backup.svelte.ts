import { backUpDaily } from '#lib/core/backup.ts';
import { folderBackups, newCopyId, type FolderBackupInfo, type FolderBackupStore } from '#lib/core/folder-backups.ts';
import type { BackupFolder, BackupFolders } from '#lib/ui/backup-folder.ts';
import type { LibraryState } from '#lib/ui/library.svelte.ts';

/** How often a page left open checks for the day's backup. */
export const CHECK_MS = 60 * 60 * 1000;
/** This copy of the app's id, in its files' names. Kept when backups stop, so choosing the folder again takes them up. */
const COPY_KEY = 'folder-backup-copy';
/** When the newest backup was made, to show while the folder can't be read. */
const LAST_KEY = 'folder-backup-last';
/** Changed when the person chooses a folder, allows access or stops, so the other open pages look again. */
const SET_KEY = 'folder-backup-set';

/** `loading`: not known yet. `paused`: the browser wants to be asked for access again, which takes a click. */
export type BackupPhase = 'loading' | 'off' | 'ok' | 'paused' | 'error';

/**
 * Daily backups to a folder on this device, with or without sync: made when the app opens, when it comes back to the
 * front, and hourly while it's open. Pages share one Web Lock, so only one makes them at a time. Backups in the cloud
 * are sync's (`SyncState`).
 */
export class BackupState {
	phase = $state<BackupPhase>('loading');
	/** The chosen folder's name. */
	name = $state('');
	last = $state<string | null>(null);
	message = $state('');
	/** The last pick ended with no folder: cancelled, or one the browser refuses. The two can't be told apart. */
	unpicked = $state(false);
	/** Whether the browser can offer a folder at all. */
	readonly offered: boolean;
	/** What needs the person's attention, for the mark on Settings; null when nothing does. */
	readonly mark = $derived(this.phase === 'paused' ? 'backups paused' : this.phase === 'error' ? 'backups failing' : null);

	#lib: LibraryState;
	#folders: BackupFolders | null;
	#folder: BackupFolder | null = null;

	constructor(lib: LibraryState, folders: BackupFolders | null) {
		this.#lib = lib;
		this.#folders = folders;
		this.offered = folders !== null;
		if (!folders) this.phase = 'off';
	}

	/** Makes the day's backup if it's due, now and from here on; returns a function that stops. Call it once the bookmarks are open. */
	start(): () => void {
		if (!this.#folders) return () => {};
		const onVisibility = () => {
			if (document.visibilityState === 'visible') void this.check();
		};
		const onStorage = (e: StorageEvent) => {
			if (e.key === SET_KEY || e.key === LAST_KEY || e.key === null) void this.check();
		};
		document.addEventListener('visibilitychange', onVisibility);
		window.addEventListener('storage', onStorage);
		const timer = setInterval(() => void this.check(), CHECK_MS);
		void this.check();
		return () => {
			document.removeEventListener('visibilitychange', onVisibility);
			window.removeEventListener('storage', onStorage);
			clearInterval(timer);
		};
	}

	/** Looks at the folder and makes today's backup unless this copy already has. Never throws: `phase` says how it went. */
	async check(): Promise<void> {
		const folders = this.#folders;
		if (!folders) return;
		await navigator.locks.request('bookmark-folder-backup', async () => {
			let folder: BackupFolder | null = null;
			try {
				folder = await folders.remembered();
				this.#folder = folder;
				this.name = folder?.name ?? '';
				this.last = folder && localStorage.getItem(LAST_KEY);
				if (!folder) return this.#now('off');
				if (!(await folder.allowed())) return this.#now('paused');
				const store = this.#store(folder);
				// The folder is always asked, never a stored day: it's quick, and finds a folder that has gone away.
				await backUpDaily(store, this.#lib.library, new Date().toISOString(), null);
				this.last = (await store.list())[0]?.modifiedTime ?? null;
				if (this.last) localStorage.setItem(LAST_KEY, this.last);
				this.#now('ok');
			} catch (e) {
				if (folder && !(await folder.allowed().catch(() => true))) this.#now('paused');
				// Without site data no choice can be read; only someone who had backups needs to hear of it.
				else if (!folder && !localStorage.getItem(LAST_KEY)) this.#now('off');
				else this.#now('error', (e as Error).message);
			}
		});
	}

	/** Opens the folder picker and backs up to the folder chosen. Call it straight from a click. */
	async choose(): Promise<void> {
		this.unpicked = false;
		try {
			const folder = await this.#folders?.pick();
			if (!folder) {
				this.unpicked = true;
				return;
			}
		} catch (e) {
			this.message = `The folder can't be used: ${(e as Error).message}`;
			return;
		}
		localStorage.removeItem(LAST_KEY);
		await this.check();
		this.#tellOthers();
	}

	/** Asks the browser for access to the folder again, then backs up. Call it straight from a click. */
	async allow(): Promise<void> {
		this.unpicked = false;
		if (!(await this.#folder?.allow())) {
			this.message = "Access wasn't allowed, so backups are still paused.";
			return;
		}
		await this.check();
		this.#tellOthers();
	}

	/** Forgets the folder. Its files stay. */
	async stop(): Promise<void> {
		await this.#folders?.forget();
		localStorage.removeItem(LAST_KEY);
		this.unpicked = false;
		await this.check();
		this.#tellOthers();
	}

	/** Every copy's backups in the folder, newest first. */
	list(): Promise<FolderBackupInfo[]> {
		return this.#open().listAll();
	}

	/** One backup's text, in the bookmarks.json format. */
	read = (id: string): Promise<string> => this.#open().read(id);

	#now(phase: BackupPhase, message = ''): void {
		this.phase = phase;
		this.message = message;
	}

	#open(): FolderBackupStore {
		if (!this.#folder) throw new Error('No backup folder is chosen.');
		return this.#store(this.#folder);
	}

	#store(folder: BackupFolder): FolderBackupStore {
		let copy = localStorage.getItem(COPY_KEY);
		if (!copy) localStorage.setItem(COPY_KEY, (copy = newCopyId()));
		return folderBackups(folder.folder, copy);
	}

	#tellOthers(): void {
		localStorage.setItem(SET_KEY, new Date().toISOString());
	}
}
