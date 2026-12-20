import { createContext } from 'svelte';
import { DriveError } from '#lib/core/drive.ts';
import { SignInExpired } from '#lib/core/google-auth.ts';
import { backUpDaily, type BackupInfo } from '#lib/core/backup.ts';
import { keepRemoved, LargeRemoval, type SyncResult } from '#lib/core/sync.ts';
import type { SyncConnector } from '#lib/platform.ts';
import type { LibraryState } from '#lib/ui/library.svelte.ts';

/** How long after the last edit a sync starts, so a burst of edits goes up together. */
export const QUIET_MS = 10_000;
const LAST_KEY = 'sync-last';
/** The day of the newest backup this device knows of, so it asks the cloud about backups once a day. */
const BACKUP_KEY = 'backup-day';

/** `held`: a sync would take away many bookmarks here, and waits for the person to keep them or accept it. */
export type SyncPhase = 'off' | 'connecting' | 'idle' | 'syncing' | 'error' | 'expired' | 'held';

/** Sync at a glance, for the status dot: its colour (`tone`), a word or two, and whether it pulses (work under way). */
export interface SyncBadge {
	tone: 'ok' | 'busy' | 'warn' | 'error' | 'off';
	label: string;
	pulse: boolean;
}

/**
 * Whether to sync when the page comes back to the front or the connection returns: when connected and not busy,
 * so the page shows what other devices did and a sync that failed offline goes through. An expired sign-in waits
 * for Sign in again.
 */
export function syncAgain(phase: SyncPhase): boolean {
	return phase === 'idle' || phase === 'error';
}

/**
 * Whether catching up needs a full sync at once, rather than first asking the cloud whether its file changed: when
 * edits wait to be sent, the last sync failed, or the state of the file this device merged isn't known.
 */
export function mustSync(phase: SyncPhase, pending: boolean, seen: string | null): boolean {
	return phase === 'error' || pending || seen === null;
}

export function syncBadge(phase: SyncPhase, pending: boolean): SyncBadge {
	switch (phase) {
		case 'off':
			return { tone: 'off', label: 'Sync off', pulse: false };
		case 'connecting':
			return { tone: 'busy', label: 'Connecting…', pulse: true };
		case 'syncing':
			return { tone: 'busy', label: 'Syncing…', pulse: true };
		case 'expired':
			return { tone: 'warn', label: 'Sign in again', pulse: false };
		case 'held':
			return { tone: 'warn', label: 'Check sync', pulse: false };
		case 'error':
			return { tone: 'error', label: 'Sync failed', pulse: false };
		case 'idle':
			return pending ? { tone: 'busy', label: 'Changes waiting', pulse: false } : { tone: 'ok', label: 'Synced', pulse: false };
	}
}

/**
 * Sync as the UI sees it: whether it's set up, what it's doing, and when it last finished. It syncs when the page
 * opens, a quiet spell after edits, when the page is hidden (so edits leave with you), and on Sync now. When the page
 * comes back to the front or the connection returns it catches up: it asks the cloud whether its file changed (a small
 * listing, no download) and syncs only if it did or edits wait here. Pages share one Web Lock, so only one syncs at a
 * time.
 */
export class SyncState {
	phase = $state<SyncPhase>('off');
	last = $state<string | null>(null);
	message = $state('');
	/** Edits saved here that haven't been through a sync yet. */
	pending = $state(false);
	/** The removal a held sync would make, while the person decides. */
	held = $state.raw<LargeRemoval | null>(null);
	readonly badge = $derived(syncBadge(this.phase, this.pending));

	readonly connector: SyncConnector;
	#lib: LibraryState;
	#timer: ReturnType<typeof setTimeout> | undefined;
	/** The state of the cloud file this device last merged, from the store's `seen`; null when unknown. */
	#seen: string | null = null;

	constructor(lib: LibraryState, connector: SyncConnector) {
		this.#lib = lib;
		this.connector = connector;
		this.last = localStorage.getItem(LAST_KEY);
	}

	/** Starts syncing if a sign-in is stored; returns a function that stops the triggers. */
	async start(): Promise<() => void> {
		const offSave = this.#lib.onSave(() => {
			if (this.phase === 'off') return;
			this.pending = true;
			clearTimeout(this.#timer);
			this.#timer = setTimeout(() => void this.syncNow(), QUIET_MS);
		});
		const onVisibility = () => {
			if (document.visibilityState === 'hidden') {
				if (this.pending) void this.syncNow();
			} else void this.catchUp();
		};
		const onOnline = () => void this.catchUp();
		document.addEventListener('visibilitychange', onVisibility);
		window.addEventListener('online', onOnline);
		if (this.connector.resume) {
			this.phase = 'connecting';
			try {
				await this.connector.resume();
			} catch (e) {
				this.message = (e as Error).message;
			}
			this.phase = 'off';
		}
		if (await this.connector.connected()) {
			this.phase = 'idle';
			void this.syncNow();
		}
		return () => {
			offSave();
			document.removeEventListener('visibilitychange', onVisibility);
			window.removeEventListener('online', onOnline);
			clearTimeout(this.#timer);
		};
	}

	async connect(): Promise<void> {
		this.phase = 'connecting';
		this.message = '';
		try {
			await this.connector.connect();
			this.phase = 'idle';
			await this.syncNow();
		} catch (e) {
			this.phase = (await this.connector.connected()) ? 'idle' : 'off';
			this.message = (e as Error).message;
		}
	}

	async disconnect(): Promise<void> {
		clearTimeout(this.#timer);
		await this.connector.disconnect();
		localStorage.removeItem(LAST_KEY);
		this.last = null;
		this.phase = 'off';
		this.message = '';
		this.pending = false;
		this.held = null;
		this.#seen = null;
	}

	/** Syncs if another device changed the cloud file since this one last merged it, or edits wait here. */
	async catchUp(): Promise<void> {
		if (!syncAgain(this.phase)) return;
		if (!mustSync(this.phase, this.pending, this.#seen)) {
			try {
				if ((await this.#stamp()) === this.#seen) return;
			} catch {
				// The check failed (offline, an expired sign-in): the sync below says what went wrong.
			}
			if (!syncAgain(this.phase)) return;
		}
		await this.syncNow();
	}

	/** The cloud file's current mark; undefined where the store can't tell, which never matches. */
	async #stamp(): Promise<string | undefined> {
		try {
			return await this.connector.remote().stamp?.();
		} catch (e) {
			if (!(e instanceof DriveError && e.status === 401)) throw e;
			await this.connector.renew();
			return this.connector.remote().stamp?.();
		}
	}

	/** Accepts a held removal: syncs, letting it through. */
	async acceptRemoval(): Promise<void> {
		if (this.phase !== 'held') return;
		await this.syncNow(true);
	}

	/** Turns down a held removal: brings back here what it would take away, then syncs, so it comes back everywhere. */
	async keepRemoved(): Promise<void> {
		const held = this.held;
		if (this.phase !== 'held' || !held) return;
		await this.#lib.apply((_, now) => keepRemoved(held.keep, now));
		this.held = null;
		this.phase = 'idle';
		await this.syncNow();
	}

	/** The daily backups beside the cloud file, newest first; empty where the service keeps none. */
	async backups(): Promise<BackupInfo[]> {
		const list = await this.#renewing(() => this.connector.remote().backups?.list() ?? Promise.resolve([]));
		return list.sort((a, b) => b.day.localeCompare(a.day) || b.modifiedTime.localeCompare(a.modifiedTime));
	}

	/** One backup's text, in the bookmarks.json format. */
	async readBackup(id: string): Promise<string> {
		return this.#renewing(async () => {
			const store = this.connector.remote().backups;
			if (!store) throw new Error(`${this.connector.service} keeps no backups.`);
			return store.read(id);
		});
	}

	/** Runs a cloud call, once more with a fresh access token if the service turned the current one down. */
	async #renewing<T>(call: () => Promise<T>): Promise<T> {
		try {
			return await call();
		} catch (e) {
			if (!(e instanceof DriveError && e.status === 401)) throw e;
			await this.connector.renew();
			return call();
		}
	}

	/** Makes today's backup if no device has yet. A failure leaves sync as it is and is tried again on the next sync. */
	async #backUp(): Promise<void> {
		try {
			const store = this.connector.remote().backups;
			if (!store) return;
			const day = await this.#renewing(() => backUpDaily(store, this.#lib.library, new Date().toISOString(), localStorage.getItem(BACKUP_KEY)));
			localStorage.setItem(BACKUP_KEY, day);
		} catch (e) {
			console.warn('The daily backup was not made:', e);
		}
	}

	/** Syncs now. A held sync waits for the person, unless `allowRemovals` (they accepted the removal). */
	async syncNow(allowRemovals = false): Promise<void> {
		if (this.phase === 'off' || this.phase === 'connecting' || this.phase === 'syncing') return;
		if (this.phase === 'held' && !allowRemovals) return;
		clearTimeout(this.#timer);
		this.phase = 'syncing';
		this.message = '';
		this.held = null;
		const waiting = this.pending;
		this.pending = false;
		try {
			const result = await navigator.locks.request('bookmark-sync', async () => {
				const r = await this.#pass(allowRemovals);
				await this.#backUp();
				return r;
			});
			this.last = new Date().toISOString();
			localStorage.setItem(LAST_KEY, this.last);
			this.message = describe(result);
			this.phase = 'idle';
		} catch (e) {
			// The edits didn't leave: they're still waiting (with any made meanwhile).
			this.pending ||= waiting;
			this.#seen = null;
			if (e instanceof LargeRemoval) {
				this.phase = 'held';
				this.held = e;
				this.message = `${e.message} Keep them here and on every device, or accept the removal.`;
			} else if (e instanceof SignInExpired) {
				this.phase = 'expired';
				this.message = `The ${this.connector.service} sign-in has expired. Sign in again to keep syncing.`;
			} else {
				this.phase = 'error';
				this.message = `Sync didn't finish: ${(e as Error).message}`;
			}
		}
	}

	async #pass(allowRemovals: boolean): Promise<SyncResult> {
		let remote = this.connector.remote();
		try {
			return await this.#lib.sync(remote, { allowRemovals });
		} catch (e) {
			if (!(e instanceof DriveError && e.status === 401)) throw e;
			// The access token was turned down early: get a new one and try once more.
			await this.connector.renew();
			remote = this.connector.remote();
			return await this.#lib.sync(remote, { allowRemovals });
		} finally {
			this.#seen = remote.seen ?? null;
		}
	}
}

function describe(r: SyncResult): string {
	const changes = (n: number) => `${n} ${n === 1 ? 'change' : 'changes'}`;
	let text = r.pulled && r.pushed ? `Received ${changes(r.pulled)} and sent ${r.pushed}.` : r.pulled ? `Received ${changes(r.pulled)}.` : r.pushed ? `Sent ${changes(r.pushed)}.` : 'Everything was already up to date.';
	if (r.invalid) text += ` ${r.invalid} unreadable ${r.invalid === 1 ? 'entry' : 'entries'} in the cloud file ${r.invalid === 1 ? 'was' : 'were'} left out.`;
	return text;
}

export const [getSync, setSync] = createContext<SyncState | null>();
