import { handleFolder } from '#lib/core/folder-fsa.ts';
import type { Folder } from '#lib/core/folder.ts';

/**
 * The folder the person chose for backups, through the browser's folder picker (File System Access API). The browser
 * remembers the folder's handle in IndexedDB, but may ask again for leave to use it: at the first use after a restart,
 * unless "Allow on every visit" was picked.
 */

declare global {
	interface Window {
		showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite'; id?: string; startIn?: string }) => Promise<FileSystemDirectoryHandle>;
	}
	interface FileSystemHandle {
		queryPermission(options?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>;
		requestPermission(options?: { mode?: 'read' | 'readwrite' }): Promise<PermissionState>;
	}
}

export interface BackupFolder {
	readonly name: string;
	readonly folder: Folder;
	/** Whether the browser lets the app write to it now, without asking. */
	allowed(): Promise<boolean>;
	/** Asks for that. Browsers allow asking only straight from a click, so call it first thing in one. */
	allow(): Promise<boolean>;
}

/** Choosing a backup folder and remembering it on this device. */
export interface BackupFolders {
	remembered(): Promise<BackupFolder | null>;
	/** Opens the browser's folder picker and remembers the choice; null when it ends with none. Call it straight from a click. */
	pick(): Promise<BackupFolder | null>;
	forget(): Promise<void>;
}

const DB = 'bookmark-manager';
const STORE = 'handles';
const KEY = 'backup-folder';

async function run<T>(mode: IDBTransactionMode, fn: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
	const db = await new Promise<IDBDatabase>((resolve, reject) => {
		const req = indexedDB.open(DB, 1);
		req.onupgradeneeded = () => req.result.createObjectStore(STORE);
		req.onsuccess = () => resolve(req.result);
		req.onerror = () => reject(req.error);
	});
	try {
		return await new Promise<T>((resolve, reject) => {
			const tx = db.transaction(STORE, mode);
			const req = fn(tx.objectStore(STORE));
			tx.oncomplete = () => resolve(req.result);
			tx.onerror = () => reject(tx.error);
			tx.onabort = () => reject(tx.error);
		});
	} finally {
		db.close();
	}
}

function backupFolder(handle: FileSystemDirectoryHandle): BackupFolder {
	const { name } = handle;
	return {
		name,
		folder: handleFolder(handle, {
			gone: `The folder "${name}" can't be found. It may have been moved, renamed or deleted.`,
			denied: `The browser no longer lets the app use the folder "${name}".`
		}),
		allowed: async () => (await handle.queryPermission({ mode: 'readwrite' })) === 'granted',
		allow: async () => (await handle.requestPermission({ mode: 'readwrite' })) === 'granted'
	};
}

/** This browser's folder picker, or null where it has none. */
export function browserBackupFolders(): BackupFolders | null {
	if (typeof window.showDirectoryPicker !== 'function') return null;
	return {
		async remembered() {
			const handle = await run<FileSystemDirectoryHandle | undefined>('readonly', (s) => s.get(KEY));
			return handle ? backupFolder(handle) : null;
		},
		async pick() {
			let handle: FileSystemDirectoryHandle;
			try {
				handle = await window.showDirectoryPicker!({ mode: 'readwrite', id: 'bookmark-backups', startIn: 'documents' });
			} catch (e) {
				// Closing the picker, turning down the browser's question and a folder the browser refuses all look the same.
				if (e instanceof DOMException && e.name === 'AbortError') return null;
				throw e;
			}
			await run('readwrite', (s) => s.put(handle, KEY));
			return backupFolder(handle);
		},
		async forget() {
			await run('readwrite', (s) => s.delete(KEY));
		}
	};
}
