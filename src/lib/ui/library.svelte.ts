import { createContext } from 'svelte';
import { browserCoordinator } from '#lib/core/coordinate.ts';
import type { Folder } from '#lib/core/folder.ts';
import { applyChange, emptyLibrary, ensureUnsorted, expireTrash, liftFromUnsorted, type Change, type Library } from '#lib/core/library.ts';
import { loadLibrary, readRecord, rewriteOutdated, saveChange, takeIn, type Coordinator, type RecordRef, type Unreadable } from '#lib/core/store.ts';
import { syncOnce, type RemoteStore, type SyncOptions, type SyncResult } from '#lib/core/sync.ts';
import type { BookmarkRecord, FolderRecord, SettingsRecord, TagRecord } from '#lib/core/types.ts';
import type { Platform } from '#lib/platform.ts';

/** An edit: reads the library and returns the records to save, stamped with `now`; `newId` makes ids for new records. */
export type Edit = (lib: Library, now: string, newId: () => string) => Change;

/**
 * The bookmarks as the UI sees them: loaded from the platform's folder, saved through it, and kept up to date with
 * saves made by other pages (the side panel and manager tab, or other tabs of the web app).
 */
export class LibraryState {
	library = $state.raw<Library>(emptyLibrary());
	unreadable = $state.raw<Unreadable[]>([]);
	phase = $state<'loading' | 'ready' | 'failed'>('loading');
	failure = $state('');

	#platform: Platform;
	#folder: Folder | null = null;
	#coordinator: Coordinator | null = null;
	#onSave = new Set<() => void>();

	constructor(platform: Platform) {
		this.#platform = platform;
	}

	/** Loads the bookmarks and starts listening to other pages; returns a function that stops listening. */
	async open(): Promise<() => void> {
		let stop = () => {};
		try {
			this.#folder = await this.#platform.folder();
			this.#coordinator = browserCoordinator('bookmark-manager');
			// Listening starts before loading: a save made meanwhile (the shortcut saves as it opens the side panel) may be
			// missing from what's loaded, so those records are read again once it is.
			const missed: RecordRef[] = [];
			let loaded = false;
			stop = this.#coordinator.listen((refs) => {
				if (loaded) void this.#reload(refs);
				else missed.push(...refs);
			});
			const { library, unreadable, outdated } = await loadLibrary(this.#folder);
			this.library = library;
			loaded = true;
			await this.#reload(missed);
			this.unreadable = unreadable;
			await rewriteOutdated(this.#folder, this.#coordinator, outdated);
			await this.apply((lib) => ensureUnsorted(lib));
			await this.apply((lib, now) => expireTrash(lib, now));
			await this.apply((lib, now) => liftFromUnsorted(lib, now));
			this.phase = 'ready';
			return stop;
		} catch (e) {
			stop();
			this.failure = e instanceof Error ? e.message : String(e);
			this.phase = 'failed';
			return () => {};
		}
	}

	/** Makes and saves an edit. Throws the edit's own message (meant for people) when it can't be made. */
	async apply(edit: Edit): Promise<Change> {
		if (!this.#folder || !this.#coordinator) throw new Error('The bookmarks are not open yet.');
		const change = edit(this.library, new Date().toISOString(), () => crypto.randomUUID());
		if (!change.folders.length && !change.bookmarks.length && !change.tags?.length && !change.settings?.length) return change;
		const saved = await saveChange(this.#folder, this.#coordinator, change);
		this.library = applyChange(this.library, saved);
		for (const fn of this.#onSave) fn();
		return saved;
	}

	/** Calls `fn` after each edit saved from this page; returns a function that stops. */
	onSave(fn: () => void): () => void {
		this.#onSave.add(fn);
		return () => this.#onSave.delete(fn);
	}

	/** One sync pass with a cloud file, then takes in what's on disk, keeping edits made here meanwhile. */
	async sync(remote: RemoteStore, options?: SyncOptions): Promise<SyncResult> {
		if (!this.#folder || !this.#coordinator) throw new Error('The bookmarks are not open yet.');
		const result = await syncOnce(this.#folder, this.#coordinator, remote, () => new Date().toISOString(), options);
		if (result.pulled) {
			const { folders, bookmarks, tags, settings } = (await loadLibrary(this.#folder)).library;
			this.library = takeIn(this.library, { folders: [...folders.values()], bookmarks: [...bookmarks.values()], tags: [...tags.values()], settings: [...settings.values()] });
		}
		return result;
	}

	/**
	 * A bookmark by its id, read from the folder when this page hasn't heard of it yet: another page's save can be
	 * pointed out here before its announcement has been taken in.
	 */
	async bookmark(id: string): Promise<BookmarkRecord | undefined> {
		if (!this.library.bookmarks.has(id)) await this.#reload([{ kind: 'bookmark', id }]);
		return this.library.bookmarks.get(id);
	}

	async #reload(refs: RecordRef[]): Promise<void> {
		if (!this.#folder) return;
		const folder = this.#folder;
		const change = { folders: [] as FolderRecord[], bookmarks: [] as BookmarkRecord[], tags: [] as TagRecord[], settings: [] as SettingsRecord[] };
		for (const ref of refs) {
			const r = await readRecord(folder, ref);
			if (!r) continue;
			if (ref.kind === 'folder') change.folders.push(r as FolderRecord);
			else if (ref.kind === 'bookmark') change.bookmarks.push(r as BookmarkRecord);
			else if (ref.kind === 'tag') change.tags.push(r as TagRecord);
			else change.settings.push(r as SettingsRecord);
		}
		this.library = takeIn(this.library, change);
	}
}

export const [getLibrary, setLibrary] = createContext<LibraryState>();
