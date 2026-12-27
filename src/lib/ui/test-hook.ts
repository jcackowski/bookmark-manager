import type { Folder } from '#lib/core/folder.ts';
import type { Change, Library } from '#lib/core/library.ts';
import { exportJson, mergedCounts, readExport, type ExportFile } from '#lib/core/transfer.ts';
import type { Edit } from '#lib/ui/library.svelte.ts';
import type { SyncPhase } from '#lib/ui/sync.svelte.ts';

/**
 * The test hook: what browser tests call on the page (`window.__bm`) to set the app up and read it back without
 * clicking through it. Only test builds load this module; their shells put it on the page.
 */

/** The part of `LibraryState` the hook uses. */
export interface HookLibrary {
	readonly library: Library;
	apply(edit: Edit): Promise<Change>;
}

/** The part of `SyncState` the hook uses. */
export interface HookSync {
	phase: SyncPhase;
	readonly message: string;
	readonly last: string | null;
	readonly pending: boolean;
	pickUp(): Promise<void>;
	syncNow(): Promise<void>;
}

/** How a sync pass ended, as the status in Settings → Sync shows it. */
export interface SyncReport {
	phase: SyncPhase;
	message: string;
	pending: boolean;
	last: string | null;
}

export interface TestHook {
	/** Merges a bookmarks.json (text or parsed) into the library, as Settings → Import does. */
	seed(file: string | object): Promise<{ folders: number; bookmarks: number; keptNewer: number; invalid: number }>;
	/** The library as Settings → Export writes it. */
	dump(): ExportFile;
	/** Deletes every stored record and this device's settings, and forgets the backup folder. Reload the page afterwards. */
	reset(): Promise<void>;
	/** Waits for any pass under way, then runs one sync pass and reports how it ended. */
	syncNow(): Promise<SyncReport>;
}

/** How long `syncNow` waits for a pass already under way, in steps of `STEP_MS`. */
const STEP_MS = 100;
const MAX_STEPS = 600;

export function testHook(deps: {
	lib: HookLibrary;
	sync: HookSync | null;
	backups?: { stop(): Promise<void> };
	folder: Folder;
	storage: { clear(): void };
	wait?: (ms: number) => Promise<void>;
}): TestHook {
	const { lib, sync, backups, folder, storage } = deps;
	const wait = deps.wait ?? ((ms: number) => new Promise<void>((done) => setTimeout(done, ms)));

	async function settle(s: HookSync): Promise<void> {
		for (let i = 0; s.phase === 'syncing' || s.phase === 'connecting'; i++) {
			if (i === MAX_STEPS) throw new Error(`Sync is still syncing after ${(MAX_STEPS * STEP_MS) / 1000} s.`);
			await wait(STEP_MS);
		}
	}

	return {
		async seed(file) {
			const { change, invalid } = readExport(typeof file === 'string' ? file : JSON.stringify(file));
			const saved = await lib.apply(() => change);
			return { ...mergedCounts(change, saved), invalid };
		},

		dump: () => exportJson(lib.library, new Date().toISOString()),

		async reset() {
			for (const entry of await folder.list('')) await folder.remove(entry.name, { recursive: true });
			await backups?.stop();
			storage.clear();
		},

		async syncNow() {
			if (!sync) throw new Error('This build has no sync set up.');
			await settle(sync);
			// A sign-in stored after the page opened (signInFake) isn't noticed until the next page load; start from it.
			if (sync.phase === 'off') await sync.pickUp();
			await sync.syncNow();
			await settle(sync);
			return { phase: sync.phase, message: sync.message, pending: sync.pending, last: sync.last };
		}
	};
}
