import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryCoordinators } from '#lib/core/coordinate.ts';
import { memoryFolder } from '#lib/core/folder-memory.ts';
import { addBookmark, applyChange, emptyLibrary, ensureUnsorted, type Library } from '#lib/core/library.ts';
import { loadLibrary, saveChange } from '#lib/core/store.ts';
import { syncOnce } from '#lib/core/sync.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';
import type { LibraryState } from '#lib/ui/library.svelte.ts';
import { SyncState } from '#lib/ui/sync.svelte.ts';
import { testCloudKey, testDestination, type TestCloud } from '#lib/ui/test-destinations.ts';

/** SyncState with the two stand-in destinations, and browser globals just large enough for it. */

type Listener = (e: { key: string | null; newValue: string | null }) => void;
let store: Map<string, string>;
let onStorage: Listener[];
const storage = {
	getItem: (k: string) => store.get(k) ?? null,
	setItem: (k: string, v: string) => void store.set(k, v),
	removeItem: (k: string) => void store.delete(k)
};
const NOW = '2026-12-23T12:00:00.000Z';

beforeEach(() => {
	store = new Map();
	onStorage = [];
	vi.useFakeTimers({ now: new Date(NOW) });
	vi.stubGlobal('localStorage', storage);
	vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: () => {}, removeEventListener: () => {} });
	vi.stubGlobal('window', { addEventListener: (type: string, fn: Listener) => void (type === 'storage' && onStorage.push(fn)), removeEventListener: () => {} });
	vi.stubGlobal('navigator', { locks: { request: (_: string, run: () => Promise<unknown>) => run() } });
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

const cloud = (id: string): TestCloud => JSON.parse(store.get(testCloudKey(id))!) as TestCloud;
const change = (id: string, part: Partial<TestCloud>) => store.set(testCloudKey(id), JSON.stringify({ ...cloud(id), ...part }));
/** What the browser tells a device's other open pages when one of them changes the choice. */
const tellOthers = (newValue: string | null) => onStorage.forEach((fn) => fn({ key: 'sync-service', newValue }));

async function page() {
	const folder = memoryFolder();
	const coordinator = memoryCoordinators().page();
	let library: Library = applyChange(emptyLibrary(), ensureUnsorted(emptyLibrary()));
	library = applyChange(library, addBookmark(library, { url: 'https://one.test/', folderId: UNSORTED_ID }, NOW, 'one'));
	await saveChange(folder, coordinator, { folders: [...library.folders.values()], bookmarks: [...library.bookmarks.values()] });
	const lib = {
		get library() {
			return library;
		},
		onSave: () => () => {},
		async sync(remote: Parameters<LibraryState['sync']>[0], options: Parameters<LibraryState['sync']>[1]) {
			const r = await syncOnce(folder, coordinator, remote, () => new Date().toISOString(), options);
			library = (await loadLibrary(folder)).library;
			return r;
		}
	} as unknown as LibraryState;
	const a = testDestination('a', 'Cloud A', storage);
	const b = testDestination('b', 'Cloud B', storage);
	return { sync: new SyncState(lib, [a, b]), a, b };
}

describe('choosing a destination', () => {
	it('stays connected to one signed in before the device stored a choice', async () => {
		const { sync, b } = await page();
		await b.connect();
		await sync.start();
		expect(sync.connector).toBe(b);
		await vi.waitFor(() => expect(sync.phase).toBe('idle'));
		expect(store.get('sync-service')).toBe('b');
	});

	it('is remembered by the next page', async () => {
		const first = await page();
		await first.sync.connect(first.b);
		const next = await page();
		await next.sync.pickUp();
		expect(next.sync.connector).toBe(next.b);
	});

	it('is off, with nothing chosen, when connecting fails', async () => {
		const { sync, a } = await page();
		await sync.connect({ ...a, connect: async () => Promise.reject(new Error('The sign-in window was closed.')) });
		expect(sync).toMatchObject({ phase: 'off', connector: null, message: 'The sign-in window was closed.' });
		expect(store.has('sync-service')).toBe(false);
	});
});

describe('switching destinations', () => {
	it('puts the whole library and a backup in the new one the same day, and leaves the old one as it was', async () => {
		const { sync, a, b } = await page();
		await sync.connect(a);
		expect(Object.keys(cloud('a').backups)).toEqual(['2026-12-23']);
		await sync.disconnect();
		expect(sync).toMatchObject({ phase: 'off', connector: null, last: null });
		const { file, version, backups } = cloud('a');
		await sync.connect(b);
		expect(sync.phase).toBe('idle');
		expect(cloud('b').file).toContain('https://one.test/');
		expect(Object.keys(cloud('b').backups)).toEqual(['2026-12-23']);
		expect(cloud('a')).toMatchObject({ file, version, backups, signedIn: false });
	});

	it('is followed by the other open pages', async () => {
		const mine = await page();
		await mine.sync.connect(mine.a);
		const other = await page();
		await other.sync.start();
		await vi.waitFor(() => expect(other.sync.phase).toBe('idle'));
		await mine.sync.disconnect();
		tellOthers(null);
		expect(other.sync).toMatchObject({ phase: 'off', connector: null });
		await mine.sync.connect(mine.b);
		tellOthers('b');
		await vi.waitFor(() => expect(other.sync.phase).toBe('idle'));
		expect(other.sync.connector).toBe(other.b);
	});

	it('ends a pass still running in another page without marking the new connection', async () => {
		const { sync, a } = await page();
		await sync.start();
		let release = () => {};
		const slow = { ...a, remote: () => ({ ...a.remote(), read: () => new Promise<string[]>((_, no) => (release = () => no(new Error('late')))) }) };
		const connecting = sync.connect(slow);
		await vi.waitFor(() => expect(sync.phase).toBe('syncing'));
		tellOthers(null);
		release();
		await connecting;
		expect(sync).toMatchObject({ phase: 'off', message: '', last: null });
		expect(store.has('backup-day')).toBe(false);
	});
});

describe('a refused sign-in', () => {
	it('is renewed, and the sync goes through', async () => {
		const { sync, a } = await page();
		await sync.connect(a);
		change('a', { refuse: 1 });
		await sync.syncNow();
		expect(sync.phase).toBe('idle');
	});

	it('asks to sign in again when renewing does not help, and signing in again works', async () => {
		const { sync, a } = await page();
		await sync.connect(a);
		change('a', { refuse: 9, renewable: false });
		await sync.syncNow();
		expect(sync).toMatchObject({ phase: 'expired', message: 'The Cloud A sign-in has expired. Sign in again to keep syncing.' });
		await sync.connect({ ...a, connect: async () => Promise.reject(new Error('Wrong password.')) });
		expect(sync).toMatchObject({ phase: 'expired', message: 'Wrong password.' });
		await sync.connect(a);
		expect(sync.phase).toBe('idle');
	});
});

describe('the daily backup in the cloud', () => {
	it('says why it was not made, without failing the sync, until it is', async () => {
		const { sync, a } = await page();
		let broken = true;
		const remote = () => {
			const r = a.remote();
			return { ...r, backups: { ...r.backups!, create: async (day: string, text: string) => (broken ? Promise.reject(new Error('Your storage is full.')) : r.backups!.create(day, text)) } };
		};
		await sync.connect({ ...a, remote });
		expect(sync).toMatchObject({ phase: 'idle', backupProblem: 'Your storage is full.', backupDay: null });
		broken = false;
		await sync.syncNow();
		expect(sync).toMatchObject({ phase: 'idle', backupProblem: '', backupDay: '2026-12-23' });
		await sync.disconnect();
		expect(sync.backupDay).toBeNull();
	});
});
