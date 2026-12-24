import { describe, expect, it } from 'vitest';
import { SignInExpired } from '#lib/core/remote-error.ts';
import { SIGNED_IN_KEY, webSignIn, type KeyValue } from '#lib/core/web-sign-in.ts';

const APP = 'https://bookmarks.example.com/';
const ENDPOINT = '/api/google-token';

function store(): KeyValue & { map: Map<string, string> } {
	const map = new Map<string, string>();
	return { map, getItem: (k) => map.get(k) ?? null, setItem: (k, v) => void map.set(k, v), removeItem: (k) => void map.delete(k) };
}

/** A web sign-in wired to fakes: `answers` are the function's replies, in order. */
function setup(answers: { status: number; body: unknown }[]) {
	const session = store();
	const local = store();
	const sent: unknown[] = [];
	const went: string[] = [];
	let now = 1_000;
	const fetcher = (async (url: string, init: RequestInit) => {
		expect(url).toBe(ENDPOINT);
		sent.push(JSON.parse(String(init.body)));
		const next = answers.shift();
		if (!next) throw new TypeError('offline');
		return new Response(JSON.stringify(next.body), { status: next.status });
	}) as unknown as typeof fetch;
	const signIn = webSignIn({ clientId: 'id', redirectUri: APP }, { fetch: fetcher, session, local, go: (u) => went.push(u), now: () => now, endpoint: ENDPOINT });
	return { signIn, session, local, sent, went, tick: (ms: number) => (now += ms) };
}

/** Starts a sign-in and returns Google's answer address for it. */
async function answerFor(t: ReturnType<typeof setup>, extra = '') {
	await t.signIn.begin();
	const state = new URL(t.went[0]!).searchParams.get('state');
	return `${APP}?state=${state}&code=4/abc${extra}`;
}

describe('webSignIn', () => {
	it('sends the person to Google with no secret and remembers the verifier for the way back', async () => {
		const t = setup([]);
		await t.signIn.begin();
		const q = new URL(t.went[0]!).searchParams;
		expect(q.get('redirect_uri')).toBe(APP);
		expect(q.get('client_secret')).toBeNull();
		expect(JSON.parse(t.session.map.get('google-sign-in')!)).toMatchObject({ state: q.get('state') });
	});

	it('recognises Google’s answer', () => {
		const t = setup([]);
		expect(t.signIn.isAnswer(`${APP}?state=s&code=c`)).toBe(true);
		expect(t.signIn.isAnswer(`${APP}?state=s&error=access_denied`)).toBe(true);
		expect(t.signIn.isAnswer(APP)).toBe(false);
	});

	it('finishes by swapping the code through the function, then serves the access token from memory', async () => {
		const t = setup([{ status: 200, body: { accessToken: 'acc', expires: 5_000 } }]);
		const answer = await answerFor(t);
		const verifier = JSON.parse(t.session.map.get('google-sign-in')!).verifier;
		await t.signIn.finish(answer);
		expect(t.sent).toEqual([{ grant: 'code', code: '4/abc', verifier }]);
		expect(t.signIn.connected()).toBe(true);
		expect(t.session.map.has('google-sign-in')).toBe(false);
		expect(await t.signIn.accessToken()).toBe('acc');
		expect(t.sent).toHaveLength(1);
	});

	it('refreshes through the function once the token has lapsed, or when forced', async () => {
		const t = setup([
			{ status: 200, body: { accessToken: 'acc', expires: 5_000 } },
			{ status: 200, body: { accessToken: 'acc2', expires: 9_000 } },
			{ status: 200, body: { accessToken: 'acc3', expires: 9_000 } }
		]);
		await t.signIn.finish(await answerFor(t));
		t.tick(4_500);
		expect(await t.signIn.accessToken()).toBe('acc2');
		expect(await t.signIn.accessToken(true)).toBe('acc3');
		expect(t.sent.slice(1)).toEqual([{ grant: 'refresh' }, { grant: 'refresh' }]);
	});

	it('turns the function’s 401 into SignInExpired', async () => {
		const t = setup([{ status: 401, body: { error: 'expired' } }]);
		await expect(t.signIn.accessToken()).rejects.toBeInstanceOf(SignInExpired);
	});

	it('refuses an answer to a different sign-in, or one used already', async () => {
		const t = setup([]);
		await t.signIn.begin();
		await expect(t.signIn.finish(`${APP}?state=other&code=4/abc`)).rejects.toThrow("didn't match");
		await expect(t.signIn.finish(`${APP}?state=other&code=4/abc`)).rejects.toThrow('already used');
		expect(t.sent).toHaveLength(0);
	});

	it('reports a cancelled sign-in', async () => {
		const t = setup([]);
		await t.signIn.begin();
		const state = new URL(t.went[0]!).searchParams.get('state');
		await expect(t.signIn.finish(`${APP}?state=${state}&error=access_denied`)).rejects.toThrow('cancelled');
	});

	it('says plainly when the function refuses or can’t be reached', async () => {
		const refused = setup([{ status: 502, body: { error: 'invalid_client' } }]);
		await expect(refused.signIn.finish(await answerFor(refused))).rejects.toThrow('refused (invalid_client)');
		const code = setup([{ status: 400, body: { error: 'code', message: "Google didn't accept the sign-in. Try connecting again." } }]);
		await expect(code.signIn.finish(await answerFor(code))).rejects.toThrow("didn't accept the sign-in");
		const offline = setup([]);
		await expect(offline.signIn.finish(await answerFor(offline))).rejects.toThrow("couldn't be reached");
	});

	it('signs out locally even when the function can’t be reached', async () => {
		const t = setup([{ status: 200, body: { accessToken: 'acc', expires: 5_000 } }]);
		await t.signIn.finish(await answerFor(t));
		await t.signIn.signOut();
		expect(t.local.map.has(SIGNED_IN_KEY)).toBe(false);
		expect(t.signIn.connected()).toBe(false);
		expect(t.sent.at(-1)).toEqual({ grant: 'sign-out' });
	});
});
