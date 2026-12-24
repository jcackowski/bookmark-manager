import { describe, expect, it } from 'vitest';
import { memoryFolder } from '#lib/core/folder-memory.ts';
import { addBookmark, addFolder, applyChange, emptyLibrary, ensureUnsorted, type Change, type Library } from '#lib/core/library.ts';
import { exportJson } from '#lib/core/transfer.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';
import type { Edit } from '#lib/ui/library.svelte.ts';
import type { SyncPhase } from '#lib/ui/sync.svelte.ts';
import { testHook, type HookLibrary, type HookSync } from '#lib/ui/test-hook.ts';

const T1 = '2026-12-17T12:00:00.000Z';

function build(...edits: ((lib: Library) => Change)[]): Library {
	return edits.reduce((lib, edit) => applyChange(lib, edit(lib)), emptyLibrary());
}

/** A library in memory that applies edits as LibraryState does, without storage. */
function fakeLibrary(start: Library): HookLibrary {
	let n = 0;
	let library = start;
	return {
		get library() {
			return library;
		},
		async apply(edit: Edit) {
			const change = edit(library, T1, () => `id-${++n}`);
			library = applyChange(library, change);
			return change;
		}
	};
}

/** A sync that records its passes; `connected` says whether a sign-in is stored. */
function fakeSync(phase: SyncPhase, connected = true): HookSync & { passes: number; message: string } {
	return {
		phase,
		message: '',
		last: null,
		pending: false,
		passes: 0,
		async pickUp() {
			if (connected) this.phase = 'idle';
		},
		async syncNow() {
			if (this.phase === 'off') return;
			this.passes++;
			this.message = 'Sent 1 change.';
			this.phase = 'idle';
		}
	};
}

const storage = () => {
	const s = { cleared: 0, clear: () => void s.cleared++ };
	return s;
};

const sample = () =>
	build(
		(l) => ensureUnsorted(l),
		(l) => addFolder(l, { name: 'Grills', parentId: null }, T1, 'grills'),
		(l) => addBookmark(l, { url: 'https://brisket.test/', title: 'Brisket', folderId: 'grills' }, T1, 'b1'),
		(l) => addBookmark(l, { url: 'https://inbox.test/', folderId: UNSORTED_ID }, T1, 'b2')
	);

describe('seed and dump', () => {
	it('loads an export file and gives back the same records', async () => {
		const file = exportJson(sample(), T1);
		const hook = testHook({ lib: fakeLibrary(build((l) => ensureUnsorted(l))), sync: null, folder: memoryFolder(), storage: storage() });
		const counts = await hook.seed(JSON.stringify(file));
		expect(counts).toMatchObject({ folders: 2, bookmarks: 2, invalid: 0 });
		const dumped = hook.dump();
		expect(dumped.folders.map((f) => f.id)).toEqual(file.folders.map((f) => f.id));
		expect(dumped.bookmarks).toEqual(file.bookmarks);
	});

	it('takes the file as an object too', async () => {
		const hook = testHook({ lib: fakeLibrary(emptyLibrary()), sync: null, folder: memoryFolder(), storage: storage() });
		await hook.seed(exportJson(sample(), T1));
		expect(hook.dump().bookmarks.map((b) => b.id).sort()).toEqual(['b1', 'b2']);
	});
});

describe('reset', () => {
	it('empties the bookmarks folder and clears this device’s settings', async () => {
		const folder = memoryFolder();
		await folder.write('folders/unsorted.json', '{}');
		await folder.write('bookmarks/b1.json', '{}');
		const s = storage();
		await testHook({ lib: fakeLibrary(emptyLibrary()), sync: null, folder, storage: s }).reset();
		expect(await folder.list('')).toEqual([]);
		expect(s.cleared).toBe(1);
	});
});

describe('syncNow', () => {
	const hookWith = (sync: HookSync | null) => testHook({ lib: fakeLibrary(emptyLibrary()), sync, folder: memoryFolder(), storage: storage(), wait: async () => {} });

	it('runs one pass and reports how it ended', async () => {
		const sync = fakeSync('idle');
		expect(await hookWith(sync).syncNow()).toEqual({ phase: 'idle', message: 'Sent 1 change.', pending: false, last: null });
		expect(sync.passes).toBe(1);
	});

	it('starts syncing when a sign-in was stored after the page opened', async () => {
		const sync = fakeSync('off', true);
		await hookWith(sync).syncNow();
		expect(sync.passes).toBe(1);
	});

	it('reports sync as off when there is no sign-in', async () => {
		const sync = fakeSync('off', false);
		expect((await hookWith(sync).syncNow()).phase).toBe('off');
		expect(sync.passes).toBe(0);
	});

	it('waits for a pass already under way before starting its own', async () => {
		const sync = fakeSync('syncing');
		let waits = 0;
		const hook = testHook({
			lib: fakeLibrary(emptyLibrary()),
			sync,
			folder: memoryFolder(),
			storage: storage(),
			wait: async () => {
				if (++waits === 3) sync.phase = 'idle';
			}
		});
		await hook.syncNow();
		expect(waits).toBe(3);
		expect(sync.passes).toBe(1);
	});

	it('gives up on a pass that never ends', async () => {
		const hook = testHook({ lib: fakeLibrary(emptyLibrary()), sync: fakeSync('syncing'), folder: memoryFolder(), storage: storage(), wait: async () => {} });
		await expect(hook.syncNow()).rejects.toThrow('still syncing');
	});

	it('says when the build has no sync', async () => {
		await expect(hookWith(null).syncNow()).rejects.toThrow('no sync');
	});
});
