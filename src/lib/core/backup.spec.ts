import { describe, expect, it } from 'vitest';
import { backUpDaily, backupsToKeep, restoreBackup, type BackupInfo } from '#lib/core/backup.ts';
import { BACKUP_FOLDER_NAME, driveBackups, SYNC_FOLDER_NAME } from '#lib/core/drive-store.ts';
import { fakeDrive } from '#lib/core/fake-drive.ts';
import { addBookmark, addFolder, applyChange, deleteTag, editBookmark, emptyLibrary, emptyTrash, ensureUnsorted, findTag, liveFolder, tagBookmarks, tagsOf, trashFolder, type Change, type Library } from '#lib/core/library.ts';
import { snapshot } from '#lib/core/sync.ts';
import { readExport } from '#lib/core/transfer.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';

const T1 = '2026-12-17T12:00:00.000Z';
const T2 = '2026-12-18T12:00:00.000Z';
const T3 = '2026-12-19T12:00:00.000Z';
const T4 = '2026-12-20T12:00:00.000Z';
const token = async () => 'test-token';

function build(...edits: ((lib: Library) => Change)[]): Library {
	return edits.reduce((lib, edit) => applyChange(lib, edit(lib)), emptyLibrary());
}

const base = () =>
	build(
		(l) => ensureUnsorted(l),
		(l) => addFolder(l, { name: 'Work', parentId: null }, T1, 'work'),
		(l) => addBookmark(l, { url: 'https://a.test/', pageTitle: 'A', folderId: 'work' }, T1, 'a'),
		(l) => addBookmark(l, { url: 'https://b.test/', pageTitle: 'B', folderId: UNSORTED_ID }, T1, 'b')
	);

/** The library as a backup holds it: through the file format and back. */
const asBackup = (lib: Library) => readExport(JSON.stringify(snapshot(lib, T1))).change;

const info = (day: string, id = day, modifiedTime = `${day}T12:00:00.000Z`): BackupInfo => ({ id, day, modifiedTime });

/** Every day from `from` back `n` days, YYYY-MM-DD. */
function daysBack(from: string, n: number): string[] {
	return Array.from({ length: n }, (_, i) => new Date(Date.parse(`${from}T00:00:00.000Z`) - i * 86_400_000).toISOString().slice(0, 10));
}

describe('backupsToKeep', () => {
	it('keeps the newest seven days, then one a week for four weeks', () => {
		// Sunday 20 December 2026, back 60 days.
		const kept = backupsToKeep(daysBack('2026-12-20', 60).map((d) => info(d))).map((b) => b.day);
		expect(kept.slice(0, 7)).toEqual(daysBack('2026-12-20', 7));
		// Weeks start on Monday: 14 December's week is covered by the daily copies, so the weekly ones are the Sundays before.
		expect(kept.slice(7)).toEqual(['2026-12-13', '2026-12-06', '2026-11-29', '2026-11-22']);
	});

	it('keeps the newest copy of a day made twice', () => {
		const kept = backupsToKeep([info('2026-12-20', 'old', '2026-12-20T01:00:00.000Z'), info('2026-12-20', 'new', '2026-12-20T02:00:00.000Z')]);
		expect(kept.map((b) => b.id)).toEqual(['new']);
	});

	it('keeps everything while there are few', () => {
		expect(backupsToKeep([info('2026-12-01'), info('2026-11-01')])).toHaveLength(2);
	});
});

describe('backUpDaily with a fake Drive', () => {
	it("makes one backup a day in a Backups folder inside the sync folder, and skips the cloud when it knows today's is made", async () => {
		const drive = fakeDrive();
		const store = driveBackups(drive.fetch, token);
		expect(await backUpDaily(store, base(), T1, null)).toBe('2026-12-17');
		const sync = drive.live().find((f) => f.name === SYNC_FOLDER_NAME)!;
		const folder = drive.live().find((f) => f.name === BACKUP_FOLDER_NAME)!;
		expect(folder.parents).toEqual([sync.id]);
		const file = drive.live().find((f) => f.name === 'bookmarks-2026-12-17.json')!;
		expect(file.parents).toEqual([folder.id]);
		expect(readExport(file.content).change.bookmarks.map((b) => b.id).sort()).toEqual(['a', 'b']);

		// Another device the same day finds today's backup and makes no second one.
		await backUpDaily(store, base(), '2026-12-17T18:00:00.000Z', null);
		expect(await store.list()).toHaveLength(1);

		// Knowing today's is made, it asks the cloud nothing.
		const before = drive.calls.length;
		await backUpDaily(store, base(), '2026-12-17T20:00:00.000Z', '2026-12-17');
		expect(drive.calls.length).toBe(before);

		await backUpDaily(store, base(), T2, '2026-12-17');
		expect((await store.list()).map((b) => b.day)).toEqual(['2026-12-17', '2026-12-18']);
	});

	it('moves backups no longer kept to the Drive trash', async () => {
		const drive = fakeDrive();
		const store = driveBackups(drive.fetch, token);
		for (const day of daysBack('2026-12-19', 9).reverse()) await backUpDaily(store, base(), `${day}T12:00:00.000Z`, null);
		await backUpDaily(store, base(), T4, null);
		const days = (await store.list()).map((b) => b.day).sort();
		// The newest seven days, plus 13 December, the one copy of the week before them.
		expect(days).toEqual(['2026-12-13', ...daysBack('2026-12-20', 7).reverse()]);
		expect([...drive.files.values()].filter((f) => f.trashed).map((f) => f.name)).toEqual(['bookmarks-2026-12-11.json', 'bookmarks-2026-12-12.json']);
	});
});

describe('restoreBackup', () => {
	it('brings back what was deleted, trashed or changed since, as the backup has it, and keeps what was added', () => {
		const then = base();
		const backup = asBackup(then);
		let lib = then;
		lib = applyChange(lib, editBookmark(lib, 'b', { title: 'Renamed' }, T2));
		lib = applyChange(lib, trashFolder(lib, 'work', T2));
		lib = applyChange(lib, emptyTrash(lib, T2));
		lib = applyChange(lib, addBookmark(lib, { url: 'https://new.test/', folderId: UNSORTED_ID }, T2, 'new'));

		const back = restoreBackup(lib, backup, T3);
		expect(back.folders.map((f) => f.id)).toEqual(['work']);
		expect(back.bookmarks.map((b) => b.id).sort()).toEqual(['a', 'b']);
		expect([...back.folders, ...back.bookmarks].every((r) => r.updated === T3)).toBe(true);
		lib = applyChange(lib, back);
		expect(liveFolder(lib, 'work')).toBeDefined();
		expect(lib.bookmarks.get('a')!.deleted).toBeNull();
		expect(lib.bookmarks.get('b')!.title).toBe('');
		expect(lib.bookmarks.get('new')!.deleted).toBeNull();
	});

	it('changes nothing that is as the backup has it', () => {
		const lib = base();
		expect(restoreBackup(lib, asBackup(lib), T3)).toEqual({ folders: [], bookmarks: [], tags: [], settings: [] });
	});

	it("puts a bookmark's tags back, stamped now so tags changed since don't win", () => {
		let then = base();
		then = applyChange(then, tagBookmarks(then, ['a'], 'reading', T1));
		const backup = asBackup(then);
		const tag = findTag(then, 'reading')!;
		let lib = applyChange(then, deleteTag(then, tag.id, T2));
		lib = applyChange(lib, editBookmark(lib, 'a', { title: 'Changed' }, T2));
		const back = restoreBackup(lib, backup, T3);
		expect(back.tags!.map((t) => t.id)).toEqual([tag.id]);
		expect(back.bookmarks[0]!.tags[tag.id]).toEqual({ on: true, at: T3 });
		lib = applyChange(lib, back);
		expect(tagsOf(lib, lib.bookmarks.get('a')!).map((t) => t.name)).toEqual(['reading']);
	});

	it('leaves a tag whose name another tag has taken since', () => {
		let then = base();
		then = applyChange(then, tagBookmarks(then, ['a'], 'reading', T1));
		const backup = asBackup(then);
		const old = findTag(then, 'reading')!;
		let lib = applyChange(then, deleteTag(then, old.id, T2));
		lib = applyChange(lib, tagBookmarks(lib, ['b'], 'reading', T2));
		expect(findTag(lib, 'reading')!.id).not.toBe(old.id);
		expect(restoreBackup(lib, backup, T3).tags).toEqual([]);
	});
});
