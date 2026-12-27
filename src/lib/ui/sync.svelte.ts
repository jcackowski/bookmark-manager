import { createContext } from 'svelte';
import { backUpDaily, type BackupInfo } from '#lib/core/backup.ts';
import { connectedDestination } from '#lib/core/destinations.ts';
import { signInRefused, SignInExpired } from '#lib/core/remote-error.ts';
import { keepRemoved, LargeRemoval, type RemoteStore, type SyncResult } from '#lib/core/sync.ts';
import type { ServerLogin, SyncConnector } from '#lib/platform.ts';
import type { LibraryState } from '#lib/ui/library.svelte.ts';

/** How long after the last edit a sync starts, so a burst of edits goes up together. */
export const QUIET_MS = 10_000;
/** The id of the destination this device syncs with. Other open pages follow a change to it. */
const SERVICE_KEY = 'sync-service';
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
 * Sync as the UI sees it: which destination it's set up with, what it's doing, and when it last finished. It syncs when the page
 * opens, a quiet spell after edits, when the page is hidden (so edits leave with you), and on Sync now. When the page
 * comes back to the front or the connection returns it catches up: it asks the cloud whether its file changed (a small
 * listing, no download) and syncs only if it did or edits wait here. Pages share one Web Lock, so only one syncs at a
 * time, and all follow when one of them disconnects or connects a destination.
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
	/** The day of the newest backup this device knows of in the cloud. */
	backupDay = $state<string | null>(null);
	/** Why the last daily backup in the cloud wasn't made; '' when it was. */
	backupProblem = $state('');

	/** The destinations to choose from. */
	readonly connectors: readonly SyncConnector[];
	/** The one connected, or being connected; null while sync is off. */
	connector = $state.raw<SyncConnector | null>(null);
	#lib: LibraryState;
	#timer: ReturnType<typeof setTimeout> | undefined;
	/** The state of the cloud file this device last merged, from the store's `seen`; null when unknown. */
	#seen: string | null = null;
	/** Stands for the current connection: replaced when it ends, so a pass still running for it changes nothing after. */
	#connection = {};

	constructor(lib: LibraryState, connectors: readonly SyncConnector[]) {
		this.#lib = lib;
		this.connectors = connectors;
		this.last = localStorage.getItem(LAST_KEY);
		this.backupDay = localStorage.getItem(BACKUP_KEY);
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
		const onStorage = (e: StorageEvent) => {
			if (e.key === SERVICE_KEY || e.key === null) void this.#follow(e.newValue);
		};
		window.addEventListener('storage', onStorage);
		for (const c of this.connectors) {
			if (!c.resume) continue;
			this.phase = 'connecting';
			try {
				if (await c.resume()) localStorage.setItem(SERVICE_KEY, c.id);
			} catch (e) {
				this.message = (e as Error).message;
			}
			this.phase = 'off';
		}
		await this.pickUp();
		void this.syncNow();
		return () => {
			offSave();
			document.removeEventListener('visibilitychange', onVisibility);
			window.removeEventListener('online', onOnline);
			window.removeEventListener('storage', onStorage);
			clearTimeout(this.#timer);
		};
	}

	/** Goes from off to connected if a destination's sign-in is stored. */
	async pickUp(): Promise<void> {
		const connector = await connectedDestination(this.connectors, localStorage.getItem(SERVICE_KEY));
		if (!connector) return;
		localStorage.setItem(SERVICE_KEY, connector.id);
		this.connector = connector;
		this.phase = 'idle';
	}

	/** Connects a destination, or signs in again to the one connected; `login` is for one on the person's own server. */
	async connect(connector: SyncConnector, login?: ServerLogin): Promise<void> {
		const expired = this.phase === 'expired';
		this.connector = connector;
		this.phase = 'connecting';
		this.message = '';
		try {
			await connector.connect(login);
			localStorage.setItem(SERVICE_KEY, connector.id);
			this.phase = 'idle';
			await this.syncNow();
		} catch (e) {
			if (await connector.connected()) this.phase = expired ? 'expired' : 'idle';
			else this.#off();
			this.message = (e as Error).message;
		}
	}

	async disconnect(): Promise<void> {
		clearTimeout(this.#timer);
		await this.connector?.disconnect();
		this.#off();
		// The next destination starts afresh: its first sync makes that day's backup there.
		localStorage.removeItem(LAST_KEY);
		localStorage.removeItem(BACKUP_KEY);
		// Last, since other open pages follow this one.
		localStorage.removeItem(SERVICE_KEY);
	}

	/** Forgets the connection in this page. */
	#off(): void {
		clearTimeout(this.#timer);
		this.#connection = {};
		this.connector = null;
		this.last = null;
		this.phase = 'off';
		this.message = '';
		this.pending = false;
		this.held = null;
		this.backupDay = null;
		this.backupProblem = '';
		this.#seen = null;
	}

	/** Another page disconnected (`id` null) or connected a destination: does the same here. */
	async #follow(id: string | null): Promise<void> {
		if (this.phase === 'connecting' || id === (this.connector?.id ?? null)) return;
		const before = this.connector;
		this.#off();
		// Looks again, so its wording no longer names a server that was disconnected.
		await before?.connected();
		const connector = this.connectors.find((c) => c.id === id);
		if (!connector || this.phase !== 'off') return;
		const connection = this.#connection;
		// This page may still hold an access token from before, for another account. Offline, the sync below says so.
		await connector.renew().catch(() => undefined);
		if (connection !== this.#connection || this.phase !== 'off') return;
		this.connector = connector;
		this.last = localStorage.getItem(LAST_KEY);
		this.backupDay = localStorage.getItem(BACKUP_KEY);
		this.phase = 'idle';
		await this.syncNow();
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
	#stamp(): Promise<string | undefined> {
		return this.#renewing(async (c) => c.remote().stamp?.());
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
		const list = await this.#renewing(async (c) => (await c.remote().backups?.list()) ?? []);
		return list.sort((a, b) => b.day.localeCompare(a.day) || b.modifiedTime.localeCompare(a.modifiedTime));
	}

	/** One backup's text, in the bookmarks.json format. */
	async readBackup(id: string): Promise<string> {
		return this.#renewing(async (c) => {
			const store = c.remote().backups;
			if (!store) throw new Error(`${c.service} keeps no backups.`);
			return store.read(id);
		});
	}

	/**
	 * Runs a call to the connected destination, once more with a renewed sign-in if the service turned the current one
	 * down. Turned down again, the sign-in has expired.
	 */
	async #renewing<T>(call: (connector: SyncConnector) => Promise<T>): Promise<T> {
		const connector = this.connector;
		if (!connector) throw new Error('Sync is off.');
		try {
			return await call(connector);
		} catch (e) {
			if (!signInRefused(e)) throw e;
			await connector.renew();
			try {
				return await call(connector);
			} catch (again) {
				throw signInRefused(again) ? new SignInExpired() : again;
			}
		}
	}

	/** Makes today's backup if no device has yet. A failure (`backupProblem`) leaves sync as it is and is tried again on the next sync. */
	async #backUp(): Promise<void> {
		const connection = this.#connection;
		try {
			const day = await this.#renewing(async (c) => {
				const store = c.remote().backups;
				return store && backUpDaily(store, this.#lib.library, new Date().toISOString(), localStorage.getItem(BACKUP_KEY));
			});
			if (connection !== this.#connection) return;
			if (day) localStorage.setItem(BACKUP_KEY, (this.backupDay = day));
			this.backupProblem = '';
		} catch (e) {
			if (connection === this.#connection) this.backupProblem = (e as Error).message;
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
		const connection = this.#connection;
		const ended = () => connection !== this.#connection;
		try {
			const result = await navigator.locks.request('bookmark-sync', async () => {
				// Another page may have disconnected while this one waited its turn.
				if (ended()) return null;
				const r = await this.#pass(allowRemovals);
				if (!ended()) await this.#backUp();
				return r;
			});
			if (!result || ended()) return;
			this.last = new Date().toISOString();
			localStorage.setItem(LAST_KEY, this.last);
			this.message = describe(result);
			this.phase = 'idle';
		} catch (e) {
			if (ended()) return;
			// The edits didn't leave: they're still waiting (with any made meanwhile).
			this.pending ||= waiting;
			this.#seen = null;
			if (e instanceof LargeRemoval) {
				this.phase = 'held';
				this.held = e;
				this.message = `${e.message} Keep them here and on every device, or accept the removal.`;
			} else if (e instanceof SignInExpired) {
				this.phase = 'expired';
				this.message = this.connector?.server ? "The server didn't accept the saved username or password. Sign in again to keep syncing." : `The ${this.connector?.service} sign-in has expired. Sign in again to keep syncing.`;
			} else {
				this.phase = 'error';
				this.message = `Sync didn't finish: ${(e as Error).message}`;
			}
		}
	}

	async #pass(allowRemovals: boolean): Promise<SyncResult> {
		let remote: RemoteStore | undefined;
		try {
			return await this.#renewing((c) => this.#lib.sync((remote = c.remote()), { allowRemovals }));
		} finally {
			this.#seen = remote?.seen ?? null;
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
