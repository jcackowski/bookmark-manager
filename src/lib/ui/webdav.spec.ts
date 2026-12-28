import { describe, expect, it } from 'vitest';
import { fakeWebdav } from '#lib/core/fake-webdav.ts';
import type { WebDavAccount } from '#lib/core/webdav.ts';
import { localAccount } from '#lib/ui/account-store.ts';
import { WEBDAV_KEY, webdavSync, type WebDavDeps } from '#lib/ui/webdav.svelte.ts';

const LOGIN = { address: 'dav.test/dav', user: ' ann ', password: 'pässword' };

function setUp(deps: Partial<WebDavDeps> = {}) {
	const server = fakeWebdav();
	const kept = new Map<string, string>();
	const store = localAccount<WebDavAccount>(WEBDAV_KEY, { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) });
	return { server, kept, connector: webdavSync({ fetch: server.fetch, store, unreachable: 'No answer.', ...deps }) };
}

describe('connecting a WebDAV server', () => {
	it('keeps the account once the folder works, and names the server', async () => {
		const { connector, kept, server } = setUp();
		expect(await connector.connected()).toBe(false);
		await connector.connect(LOGIN);
		expect(await connector.connected()).toBe(true);
		expect(JSON.parse(kept.get(WEBDAV_KEY)!)).toEqual({ url: 'https://dav.test/dav/', user: 'ann', password: 'pässword' });
		expect(connector.places.home).toContain('dav.test');
		expect(connector.server?.known).toEqual({ address: 'https://dav.test/dav/', user: 'ann' });
		await connector.remote().write('1');
		expect(server.texts()).toEqual({ 'bookmarks.json': '1' });
	});

	it('keeps nothing when it does not work, or something is missing', async () => {
		const { connector, kept } = setUp();
		await expect(connector.connect({ ...LOGIN, password: 'wrong' })).rejects.toThrow('username or password');
		await expect(connector.connect({ ...LOGIN, password: '' })).rejects.toThrow('Enter the username and password');
		await expect(connector.connect({ ...LOGIN, user: 'a:b' })).rejects.toThrow('colon');
		await expect(connector.connect({ ...LOGIN, address: 'http://dav.test/' })).rejects.toThrow('https://');
		await expect(connector.connect()).rejects.toThrow('Enter the address');
		expect(kept.size).toBe(0);
	});

	it('keeps the working account when signing in again fails', async () => {
		const { connector, kept } = setUp();
		await connector.connect(LOGIN);
		const before = kept.get(WEBDAV_KEY);
		await expect(connector.connect({ ...LOGIN, password: 'wrong' })).rejects.toThrow();
		expect(kept.get(WEBDAV_KEY)).toBe(before);
	});

	it('forgets the password on disconnect, and leaves the files', async () => {
		const released: string[] = [];
		const { connector, kept, server } = setUp({ release: async (url) => void released.push(url) });
		await connector.connect(LOGIN);
		await connector.remote().write('1');
		await connector.disconnect();
		expect(kept.size).toBe(0);
		expect(connector.server?.known).toBeNull();
		expect(released).toEqual(['https://dav.test/dav/']);
		expect(server.texts()).toEqual({ 'bookmarks.json': '1' });
	});

	it('asks for access before anything is sent, and sends nothing without it', async () => {
		const { connector, server } = setUp({ allow: async () => Promise.reject(new Error('No access.')) });
		await expect(connector.connect(LOGIN)).rejects.toThrow('No access.');
		expect(server.calls).toEqual([]);
	});
});
