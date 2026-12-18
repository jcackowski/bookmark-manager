import { browser } from 'wxt/browser';
import { authUrl, codeFrom, codeRequest, GOOGLE_TOKEN_URL, pkce, refreshRequest, tokensFrom, type GoogleClient, type Tokens } from '#lib/core/google-auth.ts';

/**
 * Google sign-in for the extension: the browser's own sign-in window (identity.launchWebAuthFlow, which Chrome and
 * Edge both support), then the token requests straight to Google. The client comes from the build's environment
 * (WXT_GOOGLE_CLIENT_ID and WXT_GOOGLE_CLIENT_SECRET); tokens stay in the extension's local storage.
 */

const STORE_KEY = 'google-tokens';

export function googleClient(): GoogleClient | null {
	const clientId = import.meta.env.WXT_GOOGLE_CLIENT_ID as string | undefined;
	const clientSecret = import.meta.env.WXT_GOOGLE_CLIENT_SECRET as string | undefined;
	if (!clientId || !clientSecret) return null;
	return { clientId, clientSecret, redirectUri: browser.identity.getRedirectURL() };
}

async function postToken(body: URLSearchParams): Promise<Record<string, unknown>> {
	const res = await fetch(GOOGLE_TOKEN_URL, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body });
	return (await res.json()) as Record<string, unknown>;
}

export async function signIn(client: GoogleClient): Promise<Tokens> {
	const { verifier, challenge } = await pkce();
	const state = crypto.randomUUID();
	// The browser rejects when the window is closed or access is refused; either way nothing was granted.
	const redirected = await browser.identity.launchWebAuthFlow({ url: authUrl(client, challenge, state), interactive: true }).catch(() => undefined);
	if (!redirected) throw new Error('Sign-in was cancelled, or Google access wasn’t allowed.');
	const code = codeFrom(redirected, state);
	const tokens = tokensFrom(await postToken(codeRequest(client, code, verifier)), Date.now());
	await browser.storage.local.set({ [STORE_KEY]: tokens });
	return tokens;
}

export async function storedTokens(): Promise<Tokens | null> {
	return ((await browser.storage.local.get(STORE_KEY))[STORE_KEY] as Tokens | undefined) ?? null;
}

/** A working access token, refreshed when the stored one has lapsed (or when `force` is set). */
export async function accessToken(client: GoogleClient, force = false): Promise<string> {
	const tokens = await storedTokens();
	if (!tokens) throw new Error('Not signed in to Google.');
	if (!force && Date.now() < tokens.expires) return tokens.accessToken;
	const fresh = tokensFrom(await postToken(refreshRequest(client, tokens.refreshToken)), Date.now(), tokens.refreshToken);
	await browser.storage.local.set({ [STORE_KEY]: fresh });
	return fresh.accessToken;
}

export async function signOut(): Promise<void> {
	await browser.storage.local.remove(STORE_KEY);
}
