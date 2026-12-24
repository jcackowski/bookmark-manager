import { codeRequest, GOOGLE_TOKEN_URL, refreshRequest, tokensFrom, type GoogleClient } from './google-auth.ts';
import { SignInExpired } from './remote-error.ts';

/**
 * The web app's token-swap function, as a plain request handler: it holds the Google client secret, swaps a sign-in
 * code for tokens and renews access later. The refresh token never reaches the page: it lives in an HttpOnly cookie
 * that only this endpoint receives. It stores nothing itself, and bookmarks never pass through it.
 */

/** Where the function is served; the cookie is limited to this path. */
export const TOKEN_PATH = '/api/google-token';
export const REFRESH_COOKIE = 'google_refresh';
/** Browsers cap cookie lifetimes at 400 days. */
const MAX_COOKIE_AGE = 400 * 24 * 60 * 60;
const MAX_BODY = 4096;

export interface TokenSwapEnv {
	clientId: string;
	clientSecret: string;
	/** The sign-in redirect Google was given; it must match exactly. */
	redirectUri: string;
	/** Origins whose pages may call this, such as `https://bookmarks.example.com`. */
	allowedOrigins: string[];
}

/** What the page gets back from a successful swap or refresh. */
export interface AccessGrant {
	accessToken: string;
	/** When the access token stops working, in ms since 1970. */
	expires: number;
}

/** Reads the function's settings from its environment; throws when one is missing, so a bad deploy fails loudly. */
export function tokenSwapEnv(vars: Record<string, string | undefined>): TokenSwapEnv {
	const need = (name: string) => {
		const value = vars[name]?.trim();
		if (!value) throw new Error(`The ${name} setting is missing.`);
		return value;
	};
	return {
		clientId: need('GOOGLE_CLIENT_ID'),
		clientSecret: need('GOOGLE_CLIENT_SECRET'),
		redirectUri: need('GOOGLE_REDIRECT_URI'),
		allowedOrigins: need('ALLOWED_ORIGINS')
			.split(',')
			.map((o) => o.trim())
			.filter(Boolean)
	};
}

type Body = { grant: 'code'; code: string; verifier: string } | { grant: 'refresh' } | { grant: 'sign-out' };

// Google's codes and PKCE verifiers use URL-safe characters only.
const CODE = /^[\w\-./]{10,512}$/;
const VERIFIER = /^[\w\-.~]{43,128}$/;

/** The request body, if it has the expected shape; null otherwise. */
export function parseBody(value: unknown): Body | null {
	if (typeof value !== 'object' || value === null) return null;
	const v = value as Record<string, unknown>;
	if (v.grant === 'refresh' || v.grant === 'sign-out') return { grant: v.grant };
	if (v.grant === 'code' && typeof v.code === 'string' && typeof v.verifier === 'string' && CODE.test(v.code) && VERIFIER.test(v.verifier)) {
		return { grant: 'code', code: v.code, verifier: v.verifier };
	}
	return null;
}

export function cookieValue(header: string | null, name: string): string {
	for (const part of (header ?? '').split(';')) {
		const [key, ...rest] = part.trim().split('=');
		if (key === name) return decodeURIComponent(rest.join('='));
	}
	return '';
}

const cookie = (value: string, maxAge: number) =>
	`${REFRESH_COOKIE}=${encodeURIComponent(value)}; Path=${TOKEN_PATH}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Strict`;

const json = (status: number, body: unknown, setCookie?: string) => {
	const headers = new Headers({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
	if (setCookie) headers.set('Set-Cookie', setCookie);
	return new Response(JSON.stringify(body), { status, headers });
};

const refused = (status: number, error: string) => json(status, { error });

/** Google's token answer, as `tokensFrom` reads it, plus how long the refresh token lasts (when it says). */
type GoogleAnswer = Parameters<typeof tokensFrom>[0] & { refresh_token_expires_in?: number };

/**
 * Answers one request. Anything that isn't a same-shaped POST from an allowed origin is turned away before Google is
 * called, so a stranger can't use the function for anything.
 */
export async function handleTokenRequest(request: Request, env: TokenSwapEnv, fetcher: typeof fetch, now: number): Promise<Response> {
	if (request.method !== 'POST') return refused(405, 'method');
	const origin = request.headers.get('Origin');
	if (!origin || !env.allowedOrigins.includes(origin)) return refused(403, 'origin');
	if (!(request.headers.get('Content-Type') ?? '').startsWith('application/json')) return refused(415, 'type');
	const text = await request.text();
	if (text.length > MAX_BODY) return refused(413, 'size');
	let parsed: unknown;
	try {
		parsed = JSON.parse(text);
	} catch {
		return refused(400, 'shape');
	}
	const body = parseBody(parsed);
	if (!body) return refused(400, 'shape');

	if (body.grant === 'sign-out') return json(200, { ok: true }, cookie('', 0));

	const client: GoogleClient = { clientId: env.clientId, clientSecret: env.clientSecret, redirectUri: env.redirectUri };
	const previous = cookieValue(request.headers.get('Cookie'), REFRESH_COOKIE);
	if (body.grant === 'refresh' && !previous) return json(401, { error: 'expired' });
	const params = body.grant === 'code' ? codeRequest(client, body.code, body.verifier) : refreshRequest(client, previous);

	let answer: GoogleAnswer;
	try {
		const res = await fetcher(GOOGLE_TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: params });
		answer = (await res.json()) as GoogleAnswer;
	} catch {
		return refused(502, "Google couldn't be reached.");
	}
	try {
		const tokens = tokensFrom(answer, now, previous);
		const grant: AccessGrant = { accessToken: tokens.accessToken, expires: tokens.expires };
		// A refresh answer carries no new refresh token: the cookie then stays as it is.
		const fresh = tokens.refreshToken !== previous;
		const age = typeof answer.refresh_token_expires_in === 'number' ? Math.min(answer.refresh_token_expires_in, MAX_COOKIE_AGE) : MAX_COOKIE_AGE;
		return json(200, grant, fresh ? cookie(tokens.refreshToken, age) : undefined);
	} catch (e) {
		if (e instanceof SignInExpired) {
			// A refused code is a failed sign-in, not an expired one: it leaves any earlier sign-in alone.
			if (body.grant === 'code') return json(400, { error: 'code', message: "Google didn't accept the sign-in. Try connecting again." });
			return json(401, { error: 'expired' }, cookie('', 0));
		}
		return refused(502, (e as Error).message);
	}
}
