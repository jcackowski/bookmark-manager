import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { DRIVE_FILE_SCOPE, GOOGLE_TOKEN_URL } from '#lib/core/google-auth.ts';
import { cookieValue, handleTokenRequest, parseBody, REFRESH_COOKIE, TOKEN_PATH, tokenSwapEnv, type TokenSwapEnv } from '#lib/core/token-swap.ts';

const ORIGIN = 'https://bookmarks.example.com';
const env: TokenSwapEnv = { clientId: 'id', clientSecret: 'shh', redirectUri: `${ORIGIN}/`, allowedOrigins: [ORIGIN] };
const NOW = 1_000_000;
const CODE = '4/0Ab-code_value';
const VERIFIER = 'v'.repeat(43);

function request(body: unknown, init: { origin?: string | null; cookie?: string; method?: string; type?: string } = {}) {
	const headers = new Headers({ 'Content-Type': init.type ?? 'application/json' });
	if (init.origin !== null) headers.set('Origin', init.origin ?? ORIGIN);
	if (init.cookie) headers.set('Cookie', init.cookie);
	const method = init.method ?? 'POST';
	return new Request(`${ORIGIN}${TOKEN_PATH}`, { method, headers, body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined });
}

/** A Google token endpoint that answers with `answer` and records what it was sent. */
function google(answer: Record<string, unknown>) {
	const sent: URLSearchParams[] = [];
	const fetcher = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
		expect(String(url)).toBe(GOOGLE_TOKEN_URL);
		sent.push(new URLSearchParams(String(init?.body)));
		return new Response(JSON.stringify(answer));
	});
	return { fetcher: fetcher as unknown as typeof fetch, sent, calls: fetcher };
}

const tokens = { access_token: 'acc', expires_in: 3599, refresh_token: 'ref', scope: DRIVE_FILE_SCOPE, refresh_token_expires_in: 604799 };

describe('tokenSwapEnv', () => {
	it('reads the settings, splitting the allowed origins', () => {
		expect(tokenSwapEnv({ GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 's', GOOGLE_REDIRECT_URI: 'r', ALLOWED_ORIGINS: 'https://a.test, http://localhost:5218' })).toEqual({
			clientId: 'id',
			clientSecret: 's',
			redirectUri: 'r',
			allowedOrigins: ['https://a.test', 'http://localhost:5218']
		});
	});
	it('names a missing setting', () => {
		expect(() => tokenSwapEnv({ GOOGLE_CLIENT_ID: 'id', GOOGLE_REDIRECT_URI: 'r', ALLOWED_ORIGINS: 'a' })).toThrow('GOOGLE_CLIENT_SECRET');
	});
});

describe('parseBody', () => {
	it('accepts the three grants', () => {
		expect(parseBody({ grant: 'code', code: CODE, verifier: VERIFIER })).toEqual({ grant: 'code', code: CODE, verifier: VERIFIER });
		expect(parseBody({ grant: 'refresh', extra: 1 })).toEqual({ grant: 'refresh' });
		expect(parseBody({ grant: 'sign-out' })).toEqual({ grant: 'sign-out' });
	});
	it('turns away other shapes', () => {
		for (const bad of [null, 'code', {}, { grant: 'token' }, { grant: 'code', code: CODE }, { grant: 'code', code: 'x', verifier: VERIFIER }, { grant: 'code', code: CODE, verifier: 'short' }, { grant: 'code', code: `${CODE}&x=1`, verifier: VERIFIER }]) {
			expect(parseBody(bad)).toBeNull();
		}
	});
});

describe('cookieValue', () => {
	it('finds one cookie among several', () => {
		expect(cookieValue(`a=1; ${REFRESH_COOKIE}=x%2Fy%3D; b=2`, REFRESH_COOKIE)).toBe('x/y=');
		expect(cookieValue(null, REFRESH_COOKIE)).toBe('');
	});
});

describe('handleTokenRequest', () => {
	it('swaps a code with the secret and PKCE, keeps the refresh token in an HttpOnly cookie, and returns only the access token', async () => {
		const g = google(tokens);
		const res = await handleTokenRequest(request({ grant: 'code', code: CODE, verifier: VERIFIER }), env, g.fetcher, NOW);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ accessToken: 'acc', expires: NOW + 3539 * 1000 });
		expect(Object.fromEntries(g.sent[0]!)).toMatchObject({ client_id: 'id', client_secret: 'shh', redirect_uri: `${ORIGIN}/`, grant_type: 'authorization_code', code: CODE, code_verifier: VERIFIER });
		expect(res.headers.get('Set-Cookie')).toBe(`${REFRESH_COOKIE}=ref; Path=${TOKEN_PATH}; Max-Age=604799; HttpOnly; Secure; SameSite=Strict`);
		expect(res.headers.get('Cache-Control')).toBe('no-store');
	});

	it('refreshes with the cookie and leaves the cookie alone', async () => {
		const g = google({ access_token: 'acc2', expires_in: 3599, scope: DRIVE_FILE_SCOPE });
		const res = await handleTokenRequest(request({ grant: 'refresh' }, { cookie: `${REFRESH_COOKIE}=ref` }), env, g.fetcher, NOW);
		expect(res.status).toBe(200);
		expect(await res.json()).toEqual({ accessToken: 'acc2', expires: NOW + 3539 * 1000 });
		expect(Object.fromEntries(g.sent[0]!)).toMatchObject({ grant_type: 'refresh_token', refresh_token: 'ref', client_secret: 'shh' });
		expect(res.headers.get('Set-Cookie')).toBeNull();
	});

	it('answers expired without calling Google when there is no cookie', async () => {
		const g = google(tokens);
		const res = await handleTokenRequest(request({ grant: 'refresh' }), env, g.fetcher, NOW);
		expect(res.status).toBe(401);
		expect(await res.json()).toEqual({ error: 'expired' });
		expect(g.calls).not.toHaveBeenCalled();
	});

	it('answers expired and clears the cookie when Google revokes the sign-in', async () => {
		const g = google({ error: 'invalid_grant' });
		const res = await handleTokenRequest(request({ grant: 'refresh' }, { cookie: `${REFRESH_COOKIE}=old` }), env, g.fetcher, NOW);
		expect(res.status).toBe(401);
		expect(res.headers.get('Set-Cookie')).toContain(`${REFRESH_COOKIE}=; Path=${TOKEN_PATH}; Max-Age=0`);
	});

	it('reports a refused sign-in code without touching the cookie', async () => {
		const g = google({ error: 'invalid_grant' });
		const res = await handleTokenRequest(request({ grant: 'code', code: CODE, verifier: VERIFIER }, { cookie: `${REFRESH_COOKIE}=old` }), env, g.fetcher, NOW);
		expect(res.status).toBe(400);
		expect(await res.json()).toMatchObject({ error: 'code', message: expect.stringContaining("didn't accept the sign-in") });
		expect(res.headers.get('Set-Cookie')).toBeNull();
	});

	it('passes on other Google refusals as a 502 with the reason', async () => {
		const g = google({ error: 'invalid_client', error_description: 'The OAuth client was not found.' });
		const res = await handleTokenRequest(request({ grant: 'code', code: CODE, verifier: VERIFIER }), env, g.fetcher, NOW);
		expect(res.status).toBe(502);
		expect((await res.json()).error).toContain('The OAuth client was not found.');
	});

	it('signs out by clearing the cookie', async () => {
		const g = google(tokens);
		const res = await handleTokenRequest(request({ grant: 'sign-out' }, { cookie: `${REFRESH_COOKIE}=ref` }), env, g.fetcher, NOW);
		expect(res.status).toBe(200);
		expect(res.headers.get('Set-Cookie')).toContain('Max-Age=0');
		expect(g.calls).not.toHaveBeenCalled();
	});

	it('turns strangers away before calling Google', async () => {
		const g = google(tokens);
		const cases: [Request, number][] = [
			[request({ grant: 'refresh' }, { origin: 'https://evil.test', cookie: `${REFRESH_COOKIE}=ref` }), 403],
			[request({ grant: 'refresh' }, { origin: null, cookie: `${REFRESH_COOKIE}=ref` }), 403],
			[request(null, { method: 'GET' }), 405],
			[request({ grant: 'refresh' }, { type: 'text/plain' }), 415],
			[request('{not json'), 400],
			[request({ grant: 'code', code: 'x'.repeat(5000), verifier: VERIFIER }), 413],
			[request({ grant: 'password' }), 400]
		];
		for (const [req, status] of cases) expect((await handleTokenRequest(req, env, g.fetcher, NOW)).status).toBe(status);
		expect(g.calls).not.toHaveBeenCalled();
	});
});

describe('the Worker', () => {
	it('is the Worker script, with no run_worker_first list (which would send missing files to the app)', () => {
		const config = readFileSync(new URL('../../../wrangler.jsonc', import.meta.url), 'utf8');
		expect(config).toContain('"main": "./worker/index.ts"');
		expect(config).not.toMatch(/^\s*"run_worker_first"/m);
	});

	it('answers 404 for any other path, and 500 at TOKEN_PATH when its settings are missing', async () => {
		const { default: worker } = await import('../../../worker/index.ts');
		expect((await worker.fetch(new Request(`${ORIGIN}/_app/immutable/missing.js`), {})).status).toBe(404);
		expect((await worker.fetch(request({ grant: 'refresh' }), {})).status).toBe(500);
	});
});
