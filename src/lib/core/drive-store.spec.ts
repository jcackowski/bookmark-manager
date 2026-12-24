import { describe, expect, it } from 'vitest';
import { memoryCoordinators } from '#lib/core/coordinate.ts';
import { RemoteError } from '#lib/core/remote-error.ts';
import { driveStore, SYNC_FILE_NAME, SYNC_FOLDER_NAME } from '#lib/core/drive-store.ts';
import { fakeDrive } from '#lib/core/fake-drive.ts';
import { memoryFolder } from '#lib/core/folder-memory.ts';
import { addBookmark, ensureUnsorted } from '#lib/core/library.ts';
import { loadLibrary, saveChange } from '#lib/core/store.ts';
import { syncOnce } from '#lib/core/sync.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';

const token = async () => 'test-token';
let n = 0;
const now = () => new Date(Date.UTC(2026, 11, 17, 13, 0, n++)).toISOString();

async function deviceWith(url: string, id: string) {
	const folder = memoryFolder();
	const coordinator = memoryCoordinators().page();
	const lib = (await loadLibrary(folder)).library;
	await saveChange(folder, coordinator, ensureUnsorted(lib));
	await saveChange(folder, coordinator, addBookmark((await loadLibrary(folder)).library, { url, folderId: UNSORTED_ID }, now(), id));
	return { folder, coordinator };
}

describe('driveStore with a fake Drive', () => {
	it('makes the Bookmark Manager folder and bookmarks.json on the first write, then updates it in place', async () => {
		const drive = fakeDrive();
		const store = driveStore(drive.fetch, token);
		expect(await store.read()).toEqual([]);
		await store.write('{"v":1}');
		const [folder, file] = drive.live();
		expect(folder).toMatchObject({ name: SYNC_FOLDER_NAME, mimeType: 'application/vnd.google-apps.folder' });
		expect(file).toMatchObject({ name: SYNC_FILE_NAME, parents: [folder!.id], content: '{"v":1}' });
		await store.write('{"v":2}');
		expect(drive.live()).toHaveLength(2);
		expect(await store.read()).toEqual(['{"v":2}']);
	});

	it('finds the file after the person renames it or moves it to another folder', async () => {
		const drive = fakeDrive();
		await driveStore(drive.fetch, token).write('{"v":1}');
		const file = drive.live().find((f) => f.name === SYNC_FILE_NAME)!;
		Object.assign(file, { name: 'my bookmarks.json', parents: ['somewhere-else'] });
		expect(await driveStore(drive.fetch, token).read()).toEqual(['{"v":1}']);
	});

	it('syncs two devices through Drive, and trashes a duplicate file made by simultaneous first syncs', async () => {
		const drive = fakeDrive();
		const a = await deviceWith('https://a.test/', 'a');
		const b = await deviceWith('https://b.test/', 'b');
		// Both devices find no file, then both create one.
		const sa = driveStore(drive.fetch, token);
		const sb = driveStore(drive.fetch, token);
		await sa.read();
		await sb.read();
		await sa.write('{"app":"bookmark-manager","format":1,"exported":"2026-12-17T00:00:00.000Z","folders":[],"bookmarks":[]}');
		await sb.write('{"app":"bookmark-manager","format":1,"exported":"2026-12-17T00:00:00.000Z","folders":[],"bookmarks":[]}');
		expect(drive.live().filter((f) => f.name === SYNC_FILE_NAME)).toHaveLength(2);

		await syncOnce(a.folder, a.coordinator, driveStore(drive.fetch, token), now);
		expect(drive.live().filter((f) => f.name === SYNC_FILE_NAME)).toHaveLength(1);
		await syncOnce(b.folder, b.coordinator, driveStore(drive.fetch, token), now);
		await syncOnce(a.folder, a.coordinator, driveStore(drive.fetch, token), now);
		const urls = async (f: typeof a) => [...(await loadLibrary(f.folder)).library.bookmarks.values()].map((x) => x.url).sort();
		expect(await urls(a)).toEqual(['https://a.test/', 'https://b.test/']);
		expect(await urls(b)).toEqual(['https://a.test/', 'https://b.test/']);
	});

	it("tells whether the cloud file changed since a sync without downloading it", async () => {
		const drive = fakeDrive();
		const a = await deviceWith('https://a.test/', 'a');
		const b = await deviceWith('https://b.test/', 'b');
		const sa = driveStore(drive.fetch, token);
		await syncOnce(a.folder, a.coordinator, sa, now);
		// A's own write was read back as written, so it counts as seen.
		expect(sa.seen).toBe(await sa.stamp!());
		// A download is a GET on one file; listing files is a GET on the collection.
		const downloads = () => drive.calls.filter((c) => /^GET .*\/files\/[^/]+$/.test(c)).length;
		const before = downloads();
		await sa.stamp!();
		expect(downloads()).toBe(before);

		await syncOnce(b.folder, b.coordinator, driveStore(drive.fetch, token), now);
		expect(await driveStore(drive.fetch, token).stamp!()).not.toBe(sa.seen);
	});

	it("doesn't count a read back that differs from what was written as seen", async () => {
		const drive = fakeDrive();
		const s = driveStore(drive.fetch, token);
		await s.read();
		await s.write('{"one":1}');
		await driveStore(drive.fetch, token).write('{"two":2}');
		await s.read();
		expect(s.seen).toBeNull();
	});

	it('passes Drive errors through, such as an expired sign-in', async () => {
		const drive = fakeDrive();
		drive.fail(401, 'Invalid Credentials');
		await expect(driveStore(drive.fetch, token).read()).rejects.toThrow(RemoteError);
	});
});
