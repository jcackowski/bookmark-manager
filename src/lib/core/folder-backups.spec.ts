import { describe, expect, it } from 'vitest';
import { backUpDaily } from '#lib/core/backup.ts';
import type { Folder } from '#lib/core/folder.ts';
import { memoryFolder } from '#lib/core/folder-memory.ts';
import { backupFileName, folderBackups, newCopyId } from '#lib/core/folder-backups.ts';
import { addBookmark, applyChange, emptyLibrary, ensureUnsorted, type Library } from '#lib/core/library.ts';
import { readExport } from '#lib/core/transfer.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';

const NOW = '2026-12-20T12:00:00.000Z';

function library(): Library {
	const lib = applyChange(emptyLibrary(), ensureUnsorted(emptyLibrary()));
	return applyChange(lib, addBookmark(lib, { url: 'https://a.test/', folderId: UNSORTED_ID }, NOW, 'a'));
}

/** Every day from 20 December 2026 back `n` days, oldest first. */
const days = (n: number) => Array.from({ length: n }, (_, i) => new Date(Date.parse(NOW) - (n - 1 - i) * 86_400_000).toISOString());

/** A folder whose writes fail the way a full disk does: the file is made, but nothing gets into it. */
const failing = (folder: Folder): Folder => ({
	...folder,
	async write(path) {
		await folder.write(path, '');
		throw new Error('The disk is full.');
	}
});

describe('newCopyId', () => {
	it('is four hex digits', () => {
		expect(newCopyId()).toMatch(/^[0-9a-f]{4}$/);
	});
});

describe('folderBackups', () => {
	it("writes the day's backup straight into the folder, once, readable as an export", async () => {
		const folder = memoryFolder();
		const store = folderBackups(folder, 'a3f9');
		await backUpDaily(store, library(), NOW, null);
		await backUpDaily(store, library(), '2026-12-20T18:00:00.000Z', null);
		expect([...folder.files.keys()]).toEqual(['bookmarks-2026-12-20-a3f9.json']);
		const text = await store.read('bookmarks-2026-12-20-a3f9.json');
		expect(readExport(text).change.bookmarks.map((b) => b.id)).toEqual(['a']);
	});

	it('gives each copy of the app its own backup of the day, and lists every copy to restore from', async () => {
		const folder = memoryFolder();
		const mine = folderBackups(folder, 'a3f9');
		const other = folderBackups(folder, 'b001');
		await backUpDaily(mine, library(), NOW, null);
		await backUpDaily(other, library(), NOW, null);
		expect((await mine.list()).map((b) => b.id)).toEqual(['bookmarks-2026-12-20-a3f9.json']);
		expect((await mine.listAll()).map((b) => [b.day, b.copy, b.mine])).toEqual([
			['2026-12-20', 'b001', false],
			['2026-12-20', 'a3f9', true]
		]);
	});

	it("clears away only its own old backups, never another copy's or a file of the person's", async () => {
		const theirs = { [backupFileName('2025-01-01', 'b001')]: '{}', 'bookmarks-2025-01-01.json': '{}', 'bookmarks-2025-01-01-a3f9 - Copy.json': '{}', 'notes.txt': 'hi', 'old/bookmarks-2025-01-01-a3f9.json': '{}' };
		const folder = memoryFolder({ ...theirs, [backupFileName('2025-01-01', 'a3f9')]: '{}' });
		const store = folderBackups(folder, 'a3f9');
		for (const day of days(20)) await backUpDaily(store, library(), day, null);
		const left = [...folder.files.keys()];
		expect(left).toEqual(expect.arrayContaining(Object.keys(theirs)));
		// 7 days, the 2 weeks before them that the 20 days reach, and the one from 2025.
		expect((await store.list()).map((b) => b.day).sort()).toEqual(['2025-01-01', '2026-12-06', '2026-12-13', ...days(7).map((d) => d.slice(0, 10))]);
	});

	it("refuses to remove or read what isn't a backup, or remove another copy's", async () => {
		const folder = memoryFolder({ 'notes.txt': 'hi', [backupFileName('2026-12-20', 'b001')]: '{}' });
		const store = folderBackups(folder, 'a3f9');
		await expect(store.remove('notes.txt')).rejects.toThrow();
		await expect(store.remove(backupFileName('2026-12-20', 'b001'))).rejects.toThrow();
		await expect(store.read('notes.txt')).rejects.toThrow();
		expect(folder.files.size).toBe(2);
	});

	it('leaves no half-written backup after a failure', async () => {
		const folder = memoryFolder();
		await expect(backUpDaily(folderBackups(failing(folder), 'a3f9'), library(), NOW, null)).rejects.toThrow('The disk is full.');
		expect(folder.files.size).toBe(0);
	});

	it('makes the backup again over an empty file left when a page closed mid-write, and clears older ones', async () => {
		const today = backupFileName('2026-12-20', 'a3f9');
		const folder = memoryFolder({ [today]: '', [backupFileName('2026-12-19', 'a3f9')]: '', [backupFileName('2026-12-19', 'b001')]: '' });
		const store = folderBackups(folder, 'a3f9');
		expect(await store.listAll()).toEqual([]);
		await backUpDaily(store, library(), NOW, null);
		expect((await store.list()).map((b) => b.id)).toEqual([today]);
		expect([...folder.files.keys()].sort()).toEqual([backupFileName('2026-12-19', 'b001'), today]);
	});

	it("skips a file whose name isn't a real date", async () => {
		const store = folderBackups(memoryFolder({ 'bookmarks-2026-99-99-a3f9.json': '{}' }), 'a3f9');
		expect(await store.listAll()).toEqual([]);
	});

	it('says so when a backup is gone by the time it is read', async () => {
		await expect(folderBackups(memoryFolder(), 'a3f9').read(backupFileName('2026-12-20', 'a3f9'))).rejects.toThrow("isn't in the folder any more");
	});
});
