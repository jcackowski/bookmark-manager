import { describe, expect, it } from 'vitest';
import { backUpDaily } from '#lib/core/backup.ts';
import { memoryCoordinators } from '#lib/core/coordinate.ts';
import { fakeWebdav, type FakeDavOptions } from '#lib/core/fake-webdav.ts';
import { memoryFolder } from '#lib/core/folder-memory.ts';
import { addBookmark, ensureUnsorted } from '#lib/core/library.ts';
import { FileChanged } from '#lib/core/remote-error.ts';
import { loadLibrary, saveChange } from '#lib/core/store.ts';
import { syncOnce } from '#lib/core/sync.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';
import { checkFolder, webdavBackups, webdavPlaces, webdavStore } from '#lib/core/webdav-store.ts';
import { webdav, type WebDavAccount } from '#lib/core/webdav.ts';

const ACCOUNT: WebDavAccount = { url: 'https://dav.test/dav/', user: 'ann', password: 'pässword' };
let n = 0;
const now = () => new Date(Date.UTC(2026, 11, 17, 13, 0, n++)).toISOString();
const davOn = (server: ReturnType<typeof fakeWebdav>, account = ACCOUNT) => webdav(server.fetch, async () => account, { unreachable: 'No answer.' });

async function deviceWith(url: string, id: string) {
	const folder = memoryFolder();
	const coordinator = memoryCoordinators().page();
	await saveChange(folder, coordinator, ensureUnsorted((await loadLibrary(folder)).library));
	await saveChange(folder, coordinator, addBookmark((await loadLibrary(folder)).library, { url, folderId: UNSORTED_ID }, now(), id));
	return { folder, coordinator, urls: async () => [...(await loadLibrary(folder)).library.bookmarks.values()].map((b) => b.url).sort() };
}

const KINDS: [string, Partial<FakeDavOptions>][] = [
	['with ETags', {}],
	['with weak ETags', { etags: 'weak' }],
	['with no ETags', { etags: 'none' }],
	['that ignores If-Match', { conditions: false }],
	['with a default XML namespace', { prefix: '' }]
];

describe.each(KINDS)('webdavStore on a server %s', (_, options) => {
	it('syncs two devices through one file', async () => {
		const server = fakeWebdav(options);
		const a = await deviceWith('https://a.test/', 'a');
		const b = await deviceWith('https://b.test/', 'b');
		await syncOnce(a.folder, a.coordinator, webdavStore(davOn(server)), now);
		await syncOnce(b.folder, b.coordinator, webdavStore(davOn(server)), now);
		await syncOnce(a.folder, a.coordinator, webdavStore(davOn(server)), now);
		expect(Object.keys(server.texts())).toEqual(['bookmarks.json']);
		expect(await a.urls()).toEqual(['https://a.test/', 'https://b.test/']);
		expect(await b.urls()).toEqual(['https://a.test/', 'https://b.test/']);
	});

	it('loses nothing when another device syncs in the middle of a pass', async () => {
		const server = fakeWebdav(options);
		const a = await deviceWith('https://a.test/', 'a');
		const b = await deviceWith('https://b.test/', 'b');
		const inner = webdavStore(davOn(server));
		let meanwhile: (() => Promise<unknown>) | null = () => syncOnce(b.folder, b.coordinator, webdavStore(davOn(server)), now);
		const store = {
			read: () => inner.read(),
			async write(text: string) {
				const run = meanwhile;
				meanwhile = null;
				await run?.();
				await inner.write(text);
			}
		};
		await syncOnce(a.folder, a.coordinator, store, now);
		// Where the server can't refuse the write, the other device puts its bookmark back on its next pass.
		await syncOnce(b.folder, b.coordinator, webdavStore(davOn(server)), now);
		await syncOnce(a.folder, a.coordinator, webdavStore(davOn(server)), now);
		expect(await a.urls()).toEqual(['https://a.test/', 'https://b.test/']);
		expect(await b.urls()).toEqual(['https://a.test/', 'https://b.test/']);
	});
});

describe('webdavStore', () => {
	it('refuses to write over a change, and to make a file another device just made', async () => {
		const server = fakeWebdav();
		const first = webdavStore(davOn(server));
		const second = webdavStore(davOn(server));
		expect(await first.read()).toEqual([]);
		await second.read();
		await first.write('1');
		await expect(second.write('2')).rejects.toThrow(FileChanged);
		await second.read();
		await first.read();
		await second.write('2');
		await expect(first.write('3')).rejects.toThrow(FileChanged);
		expect(server.texts()).toEqual({ 'bookmarks.json': '2' });
	});

	it('tells from a listing whether the file changed since a sync', async () => {
		const server = fakeWebdav();
		const a = await deviceWith('https://a.test/', 'a');
		const store = webdavStore(davOn(server));
		await syncOnce(a.folder, a.coordinator, store, now);
		const gets = () => server.calls.filter((c) => c.startsWith('GET')).length;
		const before = gets();
		expect(await store.stamp!()).toBe(store.seen);
		expect(gets()).toBe(before);
		server.put('bookmarks.json', '{}');
		expect(await store.stamp!()).not.toBe(store.seen);
	});

	it('never takes the file for seen without an ETag, or when it reads back another write', async () => {
		const without = fakeWebdav({ etags: 'none' });
		const a = await deviceWith('https://a.test/', 'a');
		const store = webdavStore(davOn(without));
		await syncOnce(a.folder, a.coordinator, store, now);
		expect(store.seen).toBeNull();
		const server = fakeWebdav();
		const other = webdavStore(davOn(server));
		await other.read();
		await other.write('1');
		server.put('bookmarks.json', '2');
		await other.read();
		expect(other.seen).toBeNull();
	});

	it('writes a deleted file again, and says so when the whole folder is gone', async () => {
		const server = fakeWebdav();
		const a = await deviceWith('https://a.test/', 'a');
		await syncOnce(a.folder, a.coordinator, webdavStore(davOn(server)), now);
		server.drop('bookmarks.json');
		await syncOnce(a.folder, a.coordinator, webdavStore(davOn(server)), now);
		expect(server.texts()['bookmarks.json']).toContain('https://a.test/');
		server.drop('bookmarks.json');
		server.drop('');
		await expect(syncOnce(a.folder, a.coordinator, webdavStore(davOn(server)), now)).rejects.toThrow("folder isn't on the server any more");
	});
});

describe('webdavBackups', () => {
	it('makes one a day in Backups, keeps the usual ones and leaves other files alone', async () => {
		const server = fakeWebdav();
		const store = webdavBackups(davOn(server));
		const { library } = await loadLibrary((await deviceWith('https://a.test/', 'a')).folder);
		expect(await store.list()).toEqual([]);
		server.put('Backups/', null);
		server.put('Backups/notes.txt', 'mine');
		for (let d = 1; d <= 20; d++) await backUpDaily(store, library, new Date(Date.UTC(2026, 10, d)).toISOString(), null);
		const days = (await store.list()).map((b) => b.day).sort();
		expect(days.slice(-7)).toEqual(['14', '15', '16', '17', '18', '19', '20'].map((d) => `2026-11-${d}`));
		expect(days.length).toBeLessThan(12);
		expect(server.texts()['Backups/notes.txt']).toBe('mine');
		expect(await store.read('bookmarks-2026-11-20.json')).toContain('https://a.test/');
	});

	it("takes another device's backup of the same day as made", async () => {
		const server = fakeWebdav();
		const store = webdavBackups(davOn(server));
		await store.create('2026-12-01', 'first');
		await store.create('2026-12-01', 'second');
		expect(await store.read('bookmarks-2026-12-01.json')).toBe('first');
	});

	it('says when a backup is gone', async () => {
		await expect(webdavBackups(davOn(fakeWebdav())).read('bookmarks-2026-12-01.json')).rejects.toThrow("isn't on the server");
	});
});

describe('checkFolder', () => {
	const check = (server: ReturnType<typeof fakeWebdav>, account?: WebDavAccount) => checkFolder(davOn(server, account), 'abcd');

	it('leaves nothing behind in a folder it can use', async () => {
		const server = fakeWebdav();
		await check(server);
		expect(server.texts()).toEqual({});
	});

	it('gives each problem its own message', async () => {
		await expect(check(fakeWebdav(), { ...ACCOUNT, password: 'wrong' })).rejects.toThrow("didn't accept the username or password");
		await expect(check(fakeWebdav(), { ...ACCOUNT, url: 'https://dav.test/dav/none/' })).rejects.toThrow("There's no folder");
		await expect(check(fakeWebdav(), { ...ACCOUNT, url: 'https://dav.test/' })).rejects.toThrow("isn't a WebDAV folder");
		await expect(check(fakeWebdav({ readOnly: true }))).rejects.toThrow('can be read, but not changed');
		const file = fakeWebdav();
		file.put('a.txt/', 'text');
		await expect(check(file, { ...ACCOUNT, url: 'https://dav.test/dav/a.txt/' })).rejects.toThrow('is a file');
	});

	it('names the test file when it cannot be taken away', async () => {
		const server = fakeWebdav();
		const dav = davOn(server);
		await expect(checkFolder({ ...dav, remove: async () => Promise.reject(new Error('No.')) }, 'abcd')).rejects.toThrow('bookmark-manager-test-abcd.txt');
	});
});

describe('webdavPlaces', () => {
	it('names the server once there is one', () => {
		expect(webdavPlaces('https://cloud.test:8443/dav/').backups).toBe('the "Backups" folder in your WebDAV folder on cloud.test:8443');
		expect(webdavPlaces(null).home).toContain('such as Nextcloud');
	});
});
