import { describe, expect, it } from 'vitest';
import { backUpDaily } from '#lib/core/backup.ts';
import { memoryCoordinators } from '#lib/core/coordinate.ts';
import { fakeGitHost } from '#lib/core/fake-git-host.ts';
import { memoryFolder } from '#lib/core/folder-memory.ts';
import { gitHost, type GitKind } from '#lib/core/git-host.ts';
import { checkRepo, gitBackups, gitPlaces, gitStore } from '#lib/core/git-store.ts';
import { addBookmark, ensureUnsorted } from '#lib/core/library.ts';
import { FileChanged } from '#lib/core/remote-error.ts';
import { loadLibrary, saveChange } from '#lib/core/store.ts';
import { syncOnce } from '#lib/core/sync.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';

const URLS: Record<GitKind, string> = { github: 'https://github.com/ann/bookmarks', gitea: 'https://git.test/ann/bookmarks' };
let n = 0;
const now = () => new Date(Date.UTC(2026, 11, 17, 13, 0, n++)).toISOString();

async function deviceWith(url: string, id: string) {
	const folder = memoryFolder();
	const coordinator = memoryCoordinators().page();
	await saveChange(folder, coordinator, ensureUnsorted((await loadLibrary(folder)).library));
	await saveChange(folder, coordinator, addBookmark((await loadLibrary(folder)).library, { url, folderId: UNSORTED_ID }, now(), id));
	return { folder, coordinator, urls: async () => [...(await loadLibrary(folder)).library.bookmarks.values()].map((b) => b.url).sort() };
}

describe.each(['github', 'gitea'] as const)('a repository on %s', (kind) => {
	type Server = ReturnType<typeof fakeGitHost>;
	const hostOn = (server: Server, token = 'good-token', url = URLS[kind]) => gitHost(kind, server.fetch, async () => ({ url, token }), { unreachable: 'No answer.', wait: async () => undefined });
	/** The waits asked for, none of them waited. */
	const waits: number[] = [];
	const storeOn = (server: Server) => gitStore(hostOn(server), async (ms) => void waits.push(ms));

	it('syncs two devices through one file, starting empty, with a commit for each change', async () => {
		const server = fakeGitHost(kind);
		const a = await deviceWith('https://a.test/', 'a');
		const b = await deviceWith('https://b.test/', 'b');
		await syncOnce(a.folder, a.coordinator, storeOn(server), now);
		await syncOnce(b.folder, b.coordinator, storeOn(server), now);
		await syncOnce(a.folder, a.coordinator, storeOn(server), now);
		expect(Object.keys(server.texts())).toEqual(['bookmarks.json']);
		expect(await a.urls()).toEqual(['https://a.test/', 'https://b.test/']);
		expect(await b.urls()).toEqual(['https://a.test/', 'https://b.test/']);
		expect(server.commits).toEqual(['Update bookmarks', 'Update bookmarks']);
	});

	it('merges and tries again when another device syncs in the middle of a pass', async () => {
		const server = fakeGitHost(kind);
		const a = await deviceWith('https://a.test/', 'a');
		const b = await deviceWith('https://b.test/', 'b');
		const inner = storeOn(server);
		let meanwhile: (() => Promise<unknown>) | null = () => syncOnce(b.folder, b.coordinator, storeOn(server), now);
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
		expect(await a.urls()).toEqual(['https://a.test/', 'https://b.test/']);
		expect(server.texts()['bookmarks.json']).toContain('https://a.test/');
		expect(server.texts()['bookmarks.json']).toContain('https://b.test/');
	});

	it('refuses to write over a change, and to make a file another device just made', async () => {
		const server = fakeGitHost(kind);
		const first = storeOn(server);
		const second = storeOn(server);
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

	it('tries again when the write is refused though the file is as it was, then says what the host said', async () => {
		const server = fakeGitHost(kind);
		server.put('bookmarks.json', '1');
		const store = storeOn(server);
		await store.read();
		server.fail(kind === 'github' ? 409 : 422);
		await store.write('2');
		expect(server.texts()['bookmarks.json']).toBe('2');
		server.options.protected = 'Changes must be made through a pull request.';
		await store.read();
		await expect(store.write('3')).rejects.toThrow('through a pull request');
	});

	it('tries a commit again when it meets another one, for the file and for backups', async () => {
		const server = fakeGitHost(kind);
		const store = storeOn(server);
		await store.read();
		server.collide(3);
		await store.write('1');
		const backups = gitBackups(hostOn(server));
		server.collide(2);
		await backups.create('2026-12-01', 'x');
		server.collide(2);
		await backups.remove('bookmarks-2026-12-01.json');
		expect(server.texts()).toEqual({ 'bookmarks.json': '1' });
		await backups.create('2026-12-01', 'x');
		server.collide(9);
		await expect(backups.remove('bookmarks-2026-12-01.json')).rejects.toThrow('busy with other changes');
	});

	it('waits for its own write to show', async () => {
		const server = fakeGitHost(kind, { lag: 2 });
		const a = await deviceWith('https://a.test/', 'a');
		const store = storeOn(server);
		waits.length = 0;
		await syncOnce(a.folder, a.coordinator, store, now);
		expect(server.commits).toHaveLength(1);
		expect(waits).toEqual([500, 1500]);
		expect(await store.stamp!()).toBe(store.seen);
	});

	it('carries text of every kind, in a file over 1 MB', async () => {
		const server = fakeGitHost(kind);
		const text = 'añ 🐦 蔵\n'.repeat(150_000);
		const store = storeOn(server);
		await store.read();
		await store.write(text);
		expect(await storeOn(server).read()).toEqual([text]);
	});

	it('tells from a listing whether the file changed since a sync', async () => {
		const server = fakeGitHost(kind);
		const a = await deviceWith('https://a.test/', 'a');
		const store = storeOn(server);
		expect(await store.stamp!()).toBe('');
		await syncOnce(a.folder, a.coordinator, store, now);
		expect(await store.stamp!()).toBe(store.seen);
		server.put('bookmarks.json', '{}');
		expect(await store.stamp!()).not.toBe(store.seen);
	});

	it('never takes for seen a read back of another write', async () => {
		const server = fakeGitHost(kind);
		const store = storeOn(server);
		await store.read();
		await store.write('1');
		server.put('bookmarks.json', '2');
		expect(await store.read()).toEqual(['2']);
		expect(store.seen).toBeNull();
	});

	it('makes one backup a day in Backups, keeps the usual ones and leaves other files alone', async () => {
		const server = fakeGitHost(kind);
		const store = gitBackups(hostOn(server));
		const { library } = await loadLibrary((await deviceWith('https://a.test/', 'a')).folder);
		expect(await store.list()).toEqual([]);
		server.put('Backups/notes.txt', 'mine');
		for (let d = 1; d <= 20; d++) await backUpDaily(store, library, new Date(Date.UTC(2026, 10, d)).toISOString(), null);
		const days = (await store.list()).map((b) => b.day).sort();
		expect(days.slice(-7)).toEqual(['14', '15', '16', '17', '18', '19', '20'].map((d) => `2026-11-${d}`));
		expect(days.length).toBeLessThan(12);
		expect(server.texts()['Backups/notes.txt']).toBe('mine');
		expect(await gitBackups(hostOn(server)).read('bookmarks-2026-11-20.json')).toContain('https://a.test/');
	});

	it("takes another device's backup of the same day as made, and says when one is gone or refused", async () => {
		const server = fakeGitHost(kind);
		const store = gitBackups(hostOn(server));
		await store.create('2026-12-01', 'first');
		await store.create('2026-12-01', 'second');
		expect(await store.read('bookmarks-2026-12-01.json')).toBe('first');
		await expect(store.read('bookmarks-2026-12-02.json')).rejects.toThrow("isn't in the repository");
		server.options.protected = 'No pushing.';
		await expect(store.create('2026-12-02', 'x')).rejects.toThrow('No pushing.');
	});

	it('checks a repository without a commit, and gives each problem its own message', async () => {
		const server = fakeGitHost(kind);
		const check = (token?: string, url = URLS[kind]) => checkRepo(hostOn(server, token, url), url);
		await check();
		await expect(check('wrong')).rejects.toThrow("didn't accept the token");
		await expect(check('read-token')).rejects.toThrow('not change it');
		await expect(check(undefined, `${URLS[kind]}2`)).rejects.toThrow("There's no repository ann/bookmarks2");
		server.options.private = false;
		await expect(check()).rejects.toThrow('is public');
		Object.assign(server.options, { private: true, archived: true });
		await expect(check()).rejects.toThrow('archived');
		expect(server.commits).toEqual([]);
	});

	it('says when the repository is gone', async () => {
		const server = fakeGitHost(kind);
		const a = await deviceWith('https://a.test/', 'a');
		const store = gitStore(hostOn(server, undefined, `${URLS[kind]}2`));
		await expect(syncOnce(a.folder, a.coordinator, store, now)).rejects.toThrow("isn't there any more");
	});
});

describe('gitPlaces', () => {
	it('names the repository once there is one', () => {
		expect(gitPlaces('gitea', 'https://git.test:3000/ann/bookmarks').backups).toBe('the "Backups" folder in your repository ann/bookmarks on git.test:3000');
		expect(gitPlaces('github', null).home).toContain('private GitHub repository');
	});
});
