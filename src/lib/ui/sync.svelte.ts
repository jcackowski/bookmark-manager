import { createContext } from 'svelte';
import { DriveError } from '#lib/core/drive.ts';
import { SignInExpired } from '#lib/core/google-auth.ts';
import type { SyncResult } from '#lib/core/sync.ts';
import type { SyncConnector } from '#lib/platform.ts';
import type { LibraryState } from '#lib/ui/library.svelte.ts';

/** How long after the last edit a sync starts, so a burst of edits goes up together. */
export const QUIET_MS = 10_000;
const LAST_KEY = 'sync-last';

export type SyncPhase = 'off' | 'connecting' | 'idle' | 'syncing' | 'error' | 'expired';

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
		case 'error':
			return { tone: 'error', label: 'Sync failed', pulse: false };
		case 'idle':
			return pending ? { tone: 'busy', label: 'Changes waiting', pulse: false } : { tone: 'ok', label: 'Synced', pulse: false };
	}
}

/**
 * Sync as the UI sees it: whether it's set up, what it's doing, and when it last finished. It syncs when the page
 * opens or comes back to the front, a quiet spell after edits, when the page is hidden (so edits leave with you),
 * when the connection returns, and on Sync now. Pages share one Web Lock, so only one syncs at a time.
 */
export class SyncState {
	phase = $state<SyncPhase>('off');
	last = $state<string | null>(null);
	message = $state('');
	/** Edits saved here that haven't been through a sync yet. */
	pending = $state(false);
	readonly badge = $derived(syncBadge(this.phase, this.pending));

	readonly connector: SyncConnector;
	#lib: LibraryState;
	#timer: ReturnType<typeof setTimeout> | undefined;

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
			if (document.visibilityState === 'hidden' ? this.pending : syncAgain(this.phase)) void this.syncNow();
		};
		const onOnline = () => {
			if (syncAgain(this.phase)) void this.syncNow();
		};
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
	}

	async syncNow(): Promise<void> {
		if (this.phase === 'off' || this.phase === 'connecting' || this.phase === 'syncing') return;
		clearTimeout(this.#timer);
		this.phase = 'syncing';
		this.message = '';
		const waiting = this.pending;
		this.pending = false;
		try {
			const result = await navigator.locks.request('bookmark-sync', () => this.#pass());
			this.last = new Date().toISOString();
			localStorage.setItem(LAST_KEY, this.last);
			this.message = describe(result);
			this.phase = 'idle';
		} catch (e) {
			// The edits didn't leave: they're still waiting (with any made meanwhile).
			this.pending ||= waiting;
			if (e instanceof SignInExpired) {
				this.phase = 'expired';
				this.message = `The ${this.connector.service} sign-in has expired. Sign in again to keep syncing.`;
			} else {
				this.phase = 'error';
				this.message = `Sync didn't finish: ${(e as Error).message}`;
			}
		}
	}

	async #pass(): Promise<SyncResult> {
		try {
			return await this.#lib.sync(this.connector.remote());
		} catch (e) {
			if (!(e instanceof DriveError && e.status === 401)) throw e;
			// The access token was turned down early: get a new one and try once more.
			await this.connector.renew();
			return this.#lib.sync(this.connector.remote());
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
