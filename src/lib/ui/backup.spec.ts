import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { memoryFolder } from '#lib/core/folder-memory.ts';
import type { Folder } from '#lib/core/folder.ts';
import { emptyLibrary, ensureUnsorted, applyChange } from '#lib/core/library.ts';
import type { BackupFolder, BackupFolders } from '#lib/ui/backup-folder.ts';
import { BackupState, CHECK_MS } from '#lib/ui/backup.svelte.ts';
import type { LibraryState } from '#lib/ui/library.svelte.ts';

/** BackupState with a stand-in for the browser's folder picker, and browser globals just large enough for it. */

type Listener = (e: { key: string | null }) => void;
let store: Map<string, string>;
let onStorage: Set<Listener>;
let onVisible: Set<() => void>;
let queue: Promise<unknown>;

beforeEach(() => {
	store = new Map();
	onStorage = new Set();
	onVisible = new Set();
	queue = Promise.resolve();
	vi.useFakeTimers({ now: new Date('2026-12-23T12:00:00.000Z') });
	vi.stubGlobal('localStorage', {
		getItem: (k: string) => store.get(k) ?? null,
		setItem: (k: string, v: string) => void store.set(k, v),
		removeItem: (k: string) => void store.delete(k)
	});
	vi.stubGlobal('document', { visibilityState: 'visible', addEventListener: (_: string, fn: () => void) => onVisible.add(fn), removeEventListener: (_: string, fn: () => void) => onVisible.delete(fn) });
	vi.stubGlobal('window', { addEventListener: (_: string, fn: Listener) => onStorage.add(fn), removeEventListener: (_: string, fn: Listener) => onStorage.delete(fn) });
	vi.stubGlobal('navigator', { locks: { request: (_: string, run: () => Promise<unknown>) => (queue = queue.then(run, run)) } });
});
afterEach(() => {
	vi.unstubAllGlobals();
	vi.useRealTimers();
});

const lib = { library: applyChange(emptyLibrary(), ensureUnsorted(emptyLibrary())) } as unknown as LibraryState;

/** A disk with one folder on it, whose access and faults a test sets; `folders` is one browser's picker for it. */
function disk() {
	const memory = memoryFolder();
	const at = { access: true, grants: true, fault: null as string | null, picks: true };
	let saved: BackupFolder | null = null;
	const working = <A extends unknown[], T>(fn: (...a: A) => Promise<T>) => async (...a: A) => {
		if (at.fault) throw new Error(at.fault);
		return fn(...a);
	};
	const folder: Folder = { ...memory, list: working(memory.list), write: working(memory.write), read: working(memory.read) };
	const picked: BackupFolder = { name: 'Backups', folder, allowed: async () => at.access, allow: async () => (at.access ||= at.grants) };
	const folders: BackupFolders = {
		remembered: async () => saved,
		pick: async () => (at.picks ? (saved = picked) : null),
		forget: async () => void (saved = null)
	};
	return { at, folders, days: () => [...memory.files.keys()].map((n) => n.slice(10, 20)).sort() };
}

/** Lets the checks that events set off finish. */
const settle = () => vi.advanceTimersByTimeAsync(0);
const nextDay = () => vi.setSystemTime(Date.now() + 86_400_000);
const comeBack = async () => {
	onVisible.forEach((fn) => fn());
	await settle();
};

describe('folder backups', () => {
	it('are off, and not offered, where the browser has no folder picker', async () => {
		const backups = new BackupState(lib, null);
		await backups.start();
		await settle();
		expect(backups).toMatchObject({ offered: false, phase: 'off', mark: null });
	});

	it('are made when a folder is chosen, then once a day when the app opens, comes back or stays open', async () => {
		const { folders, days } = disk();
		const backups = new BackupState(lib, folders);
		const stop = backups.start();
		await settle();
		expect(backups.phase).toBe('off');
		await backups.choose();
		expect(backups).toMatchObject({ phase: 'ok', name: 'Backups', mark: null });
		expect(days()).toEqual(['2026-12-23']);
		await comeBack();
		expect(days()).toEqual(['2026-12-23']);
		nextDay();
		await comeBack();
		expect(days()).toEqual(['2026-12-23', '2026-12-24']);
		vi.setSystemTime(new Date('2026-12-24T23:30:00.000Z'));
		await vi.advanceTimersByTimeAsync(CHECK_MS);
		expect(days()).toEqual(['2026-12-23', '2026-12-24', '2026-12-25']);
		stop();
		nextDay();
		const next = new BackupState(lib, folders);
		next.start();
		await settle();
		expect(next.phase).toBe('ok');
		expect(days()).toHaveLength(4);
	});

	it('pause when the browser takes access back, and go on after Allow access', async () => {
		const { at, folders, days } = disk();
		const backups = new BackupState(lib, folders);
		backups.start();
		await backups.choose();
		at.access = false;
		nextDay();
		await comeBack();
		expect(backups).toMatchObject({ phase: 'paused', mark: 'backups paused' });
		expect(days()).toHaveLength(1);
		at.grants = false;
		await backups.allow();
		expect(backups.phase).toBe('paused');
		expect(backups.message).toMatch(/wasn't allowed/);
		at.grants = true;
		await backups.allow();
		expect(backups).toMatchObject({ phase: 'ok', message: '', mark: null });
		expect(days()).toHaveLength(2);
	});

	it('say what went wrong with a folder, and try again later', async () => {
		const { at, folders, days } = disk();
		const backups = new BackupState(lib, folders);
		backups.start();
		await backups.choose();
		at.fault = 'The folder "Backups" can\'t be found.';
		await comeBack();
		expect(backups).toMatchObject({ phase: 'error', message: at.fault, mark: 'backups failing' });
		at.fault = null;
		nextDay();
		await vi.advanceTimersByTimeAsync(CHECK_MS);
		expect(backups).toMatchObject({ phase: 'ok', message: '' });
		expect(days()).toHaveLength(2);
	});

	it("are off when the browser can't say which folder was chosen, unless there were backups before", async () => {
		const { folders } = disk();
		const broken: BackupFolders = { ...folders, remembered: async () => Promise.reject(new Error('Storage is blocked.')) };
		const backups = new BackupState(lib, broken);
		await backups.check();
		expect(backups).toMatchObject({ phase: 'off', mark: null });
		store.set('folder-backup-last', '2026-12-22T12:00:00.000Z');
		await backups.check();
		expect(backups).toMatchObject({ phase: 'error', message: 'Storage is blocked.' });
	});

	it('are paused, not failing, when access goes away in the middle of a backup', async () => {
		const { at, folders } = disk();
		const backups = new BackupState(lib, folders);
		await backups.choose();
		at.fault = 'denied';
		let asked = 0;
		const folder = (await folders.remembered())!;
		folder.allowed = async () => ++asked === 1;
		await backups.check();
		expect(backups.phase).toBe('paused');
	});

	it('stay as they are when picking ends with no folder', async () => {
		const { at, folders, days } = disk();
		const backups = new BackupState(lib, folders);
		await backups.check();
		at.picks = false;
		await backups.choose();
		expect(backups).toMatchObject({ phase: 'off', unpicked: true });
		at.picks = true;
		await backups.choose();
		expect(backups).toMatchObject({ phase: 'ok', unpicked: false });
		at.picks = false;
		await backups.choose();
		expect(backups).toMatchObject({ phase: 'ok', unpicked: true });
		expect(days()).toHaveLength(1);
	});

	it('stop without touching the files, and take them up again if the folder is chosen again', async () => {
		const { folders, days } = disk();
		const backups = new BackupState(lib, folders);
		await backups.choose();
		await backups.stop();
		expect(backups).toMatchObject({ phase: 'off', last: null });
		nextDay();
		await backups.check();
		expect(days()).toEqual(['2026-12-23']);
		await backups.choose();
		expect((await backups.list()).map((b) => b.mine)).toEqual([true, true]);
	});

	it('are followed by the other open pages', async () => {
		const { folders } = disk();
		const mine = new BackupState(lib, folders);
		const other = new BackupState(lib, folders);
		other.start();
		await mine.choose();
		onStorage.forEach((fn) => fn({ key: 'folder-backup-set' }));
		await settle();
		expect(other).toMatchObject({ phase: 'ok', last: mine.last });
		await mine.stop();
		onStorage.forEach((fn) => fn({ key: 'folder-backup-set' }));
		await settle();
		expect(other.phase).toBe('off');
	});
});
