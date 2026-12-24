import { authUrl, codeFrom, pkce } from './google-auth.ts';
import { SignInExpired } from './remote-error.ts';
import type { AccessGrant } from './token-swap.ts';

/**
 * Google sign-in for the web app. The page goes to Google and comes back with a code; the token-swap function swaps
 * it, keeping the refresh token in a cookie the page can't read, and hands back short-lived access tokens. The page
 * keeps only the access token, in memory, and a flag saying a sign-in exists.
 */

/** A string store with the shape of `sessionStorage` and `localStorage`. */
export interface KeyValue {
	getItem(key: string): string | null;
	setItem(key: string, value: string): void;
	removeItem(key: string): void;
}

export interface WebSignInDeps {
	fetch: typeof fetch;
	/** Survives the trip to Google and back, in this tab only (sessionStorage). */
	session: KeyValue;
	/** Survives closing the app (localStorage). */
	local: KeyValue;
	/** Leaves the page for Google's sign-in. */
	go(url: string): void;
	now(): number;
	/** The token-swap function's address. */
	endpoint: string;
}

export interface WebClient {
	clientId: string;
	/** The app's own address that Google sends the person back to. */
	redirectUri: string;
}

const PENDING_KEY = 'google-sign-in';
export const SIGNED_IN_KEY = 'google-signed-in';

export interface WebSignIn {
	connected(): boolean;
	/** Starts a sign-in: the page leaves for Google and comes back to the redirect address. */
	begin(): Promise<void>;
	/** Whether `url` is Google's answer to a sign-in; reading it is left to `finish`. */
	isAnswer(url: string): boolean;
	/** Completes a sign-in from Google's answer. */
	finish(url: string): Promise<void>;
	/** A working access token, renewed through the function when it has lapsed (or when `force` is set). */
	accessToken(force?: boolean): Promise<string>;
	signOut(): Promise<void>;
}

export function webSignIn(client: WebClient, deps: WebSignInDeps): WebSignIn {
	let grant: AccessGrant | null = null;

	async function call(body: object): Promise<AccessGrant> {
		let res: Response;
		try {
			res = await deps.fetch(deps.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify(body) });
		} catch {
			throw new Error("The sign-in service couldn't be reached. Check the connection and try again.");
		}
		const answer = (await res.json().catch(() => ({}))) as Partial<AccessGrant> & { error?: string; message?: string };
		if (res.status === 401) throw new SignInExpired();
		if (answer.message) throw new Error(answer.message);
		if (!res.ok) throw new Error(`The sign-in service refused (${answer.error ?? res.status}).`);
		if (typeof answer.accessToken !== 'string' || typeof answer.expires !== 'number') throw new Error('The sign-in service sent an incomplete answer.');
		return { accessToken: answer.accessToken, expires: answer.expires };
	}

	return {
		connected: () => deps.local.getItem(SIGNED_IN_KEY) !== null,

		async begin() {
			const { verifier, challenge } = await pkce();
			const state = crypto.randomUUID();
			deps.session.setItem(PENDING_KEY, JSON.stringify({ state, verifier }));
			deps.go(authUrl({ ...client, clientSecret: '' }, challenge, state));
		},

		isAnswer(url) {
			const q = new URL(url).searchParams;
			return q.has('state') && (q.has('code') || q.has('error'));
		},

		async finish(url) {
			const saved = deps.session.getItem(PENDING_KEY);
			deps.session.removeItem(PENDING_KEY);
			if (!saved) throw new Error("This sign-in wasn't started here, or it was already used. Try connecting again.");
			const { state, verifier } = JSON.parse(saved) as { state: string; verifier: string };
			const code = codeFrom(url, state);
			grant = await call({ grant: 'code', code, verifier });
			deps.local.setItem(SIGNED_IN_KEY, new Date(deps.now()).toISOString());
		},

		async accessToken(force = false) {
			if (!force && grant && deps.now() < grant.expires) return grant.accessToken;
			grant = await call({ grant: 'refresh' });
			return grant.accessToken;
		},

		async signOut() {
			grant = null;
			deps.local.removeItem(SIGNED_IN_KEY);
			// Forgetting here matters most; the cookie is cleared too when the function can be reached.
			await deps
				.fetch(deps.endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, credentials: 'same-origin', body: JSON.stringify({ grant: 'sign-out' }) })
				.catch(() => undefined);
		}
	};
}
