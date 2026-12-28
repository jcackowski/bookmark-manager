import { describe, expect, it } from 'vitest';
import { fakeGitHost } from '#lib/core/fake-git-host.ts';
import type { GitAccount, GitKind } from '#lib/core/git-host.ts';
import { localAccount } from '#lib/ui/account-store.ts';
import { GIT_KEYS, gitSync, type GitDeps } from '#lib/ui/git.svelte.ts';

const URLS: Record<GitKind, string> = { github: 'https://github.com/ann/bookmarks', gitea: 'https://git.test/ann/bookmarks' };

describe.each(['github', 'gitea'] as const)('connecting a repository on %s', (kind) => {
	const LOGIN = { address: `${URLS[kind]}.git`, user: '', password: ' good-token ' };

	function setUp(deps: Partial<GitDeps> = {}) {
		const server = fakeGitHost(kind);
		const kept = new Map<string, string>();
		const store = localAccount<GitAccount>(GIT_KEYS[kind], { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: (k) => void kept.delete(k) });
		return { server, kept, connector: gitSync(kind, { fetch: server.fetch, store, unreachable: 'No answer.', ...deps }) };
	}

	it('keeps the account once the repository works, and names it', async () => {
		const { connector, kept, server } = setUp();
		expect(await connector.connected()).toBe(false);
		await connector.connect(LOGIN);
		expect(await connector.connected()).toBe(true);
		expect(JSON.parse(kept.get(GIT_KEYS[kind])!)).toEqual({ url: URLS[kind], token: 'good-token' });
		expect(connector.places.home).toContain('ann/bookmarks');
		expect(connector.server?.known).toEqual({ address: URLS[kind], user: '' });
		await connector.remote().write('1');
		expect(server.texts()).toEqual({ 'bookmarks.json': '1' });
	});

	it('keeps nothing when it does not work, or something is missing', async () => {
		const { connector, kept, server } = setUp();
		await expect(connector.connect({ ...LOGIN, password: 'wrong' })).rejects.toThrow("didn't accept the token");
		await expect(connector.connect({ ...LOGIN, password: 'read-token' })).rejects.toThrow('not change it');
		await expect(connector.connect({ ...LOGIN, address: `${URLS[kind]}2` })).rejects.toThrow("There's no repository");
		await expect(connector.connect({ ...LOGIN, password: ' ' })).rejects.toThrow('Enter the token');
		await expect(connector.connect({ ...LOGIN, password: 'tök en' })).rejects.toThrow("isn't a token");
		await expect(connector.connect()).rejects.toThrow('Enter the address');
		expect(kept.size).toBe(0);
		expect(server.commits).toEqual([]);
	});

	it('keeps the working account when signing in again fails', async () => {
		const { connector, kept } = setUp();
		await connector.connect(LOGIN);
		const before = kept.get(GIT_KEYS[kind]);
		await expect(connector.connect({ ...LOGIN, password: 'wrong' })).rejects.toThrow();
		expect(kept.get(GIT_KEYS[kind])).toBe(before);
	});

	it('forgets the token on disconnect, and leaves the files', async () => {
		const released: string[] = [];
		const { connector, kept, server } = setUp({ release: async (url) => void released.push(url) });
		await connector.connect(LOGIN);
		await connector.remote().write('1');
		await connector.disconnect();
		expect(kept.size).toBe(0);
		expect(connector.server?.known).toBeNull();
		expect(released).toEqual([URLS[kind]]);
		expect(server.texts()).toEqual({ 'bookmarks.json': '1' });
	});

	it('asks for access before anything is sent, and sends nothing without it', async () => {
		const { connector, server } = setUp({ allow: async () => Promise.reject(new Error('No access.')) });
		await expect(connector.connect(LOGIN)).rejects.toThrow('No access.');
		expect(server.calls).toEqual([]);
	});
});
