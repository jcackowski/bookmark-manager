/**
 * Google sign-in with the authorization-code flow and PKCE, as pure steps: the platform opens the sign-in page
 * (`authUrl`), hands back the address Google redirected to (`codeFrom`), and posts the token requests these build.
 */

export const GOOGLE_AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
export const GOOGLE_TOKEN_URL = 'https://oauth2.googleapis.com/token';
export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

export interface GoogleClient {
	clientId: string;
	/** Web application clients need it in token requests; in a browser extension it isn't secret. */
	clientSecret: string;
	redirectUri: string;
}

export interface Tokens {
	accessToken: string;
	/** When the access token stops working, in ms since 1970. */
	expires: number;
	refreshToken: string;
}

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/** A random PKCE verifier, and the challenge sent with the sign-in request. */
export async function pkce(): Promise<{ verifier: string; challenge: string }> {
	const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
	const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
	return { verifier, challenge: base64url(digest) };
}

/**
 * The sign-in page address. `select_account` always shows Google's account picker, rather than using whichever account
 * the browser is signed in to; `consent` makes Google return a refresh token every time, not only the first.
 */
export function authUrl(client: GoogleClient, challenge: string, state: string, loginHint = ''): string {
	const q = new URLSearchParams({
		client_id: client.clientId,
		redirect_uri: client.redirectUri,
		response_type: 'code',
		scope: DRIVE_FILE_SCOPE,
		access_type: 'offline',
		prompt: 'select_account consent',
		code_challenge: challenge,
		code_challenge_method: 'S256',
		state
	});
	if (loginHint) q.set('login_hint', loginHint);
	return `${GOOGLE_AUTH_URL}?${q}`;
}

/** The code from the address Google redirected to, after checking it answers this sign-in. */
export function codeFrom(redirected: string, state: string): string {
	const q = new URL(redirected).searchParams;
	const error = q.get('error');
	if (error) throw new Error(error === 'access_denied' ? 'Sign-in was cancelled.' : `Google refused the sign-in (${error}).`);
	if (q.get('state') !== state) throw new Error("The sign-in answer didn't match this sign-in. Try again.");
	const code = q.get('code');
	if (!code) throw new Error('Google sent no sign-in code. Try again.');
	return code;
}

export const codeRequest = (client: GoogleClient, code: string, verifier: string) =>
	new URLSearchParams({ client_id: client.clientId, client_secret: client.clientSecret, redirect_uri: client.redirectUri, grant_type: 'authorization_code', code, code_verifier: verifier });

export const refreshRequest = (client: GoogleClient, refreshToken: string) =>
	new URLSearchParams({ client_id: client.clientId, client_secret: client.clientSecret, grant_type: 'refresh_token', refresh_token: refreshToken });

interface TokenResponse {
	access_token?: string;
	expires_in?: number;
	refresh_token?: string;
	scope?: string;
	error?: string;
	error_description?: string;
}

/**
 * Tokens from a token endpoint answer. A refresh answer carries no new refresh token, so the old one is kept.
 * `invalid_grant` means the sign-in was revoked or expired: the person has to sign in again.
 */
export function tokensFrom(body: TokenResponse, now: number, previousRefresh = ''): Tokens {
	if (body.error) {
		if (body.error === 'invalid_grant') throw new SignInExpired();
		throw new Error(`Google refused the token request: ${body.error_description || body.error}.`);
	}
	if (!body.access_token || !body.expires_in) throw new Error('Google sent an incomplete token answer.');
	if (body.scope !== undefined && !body.scope.split(' ').includes(DRIVE_FILE_SCOPE)) throw new Error('Google Drive access was not granted. Sign in again and allow it.');
	const refreshToken = body.refresh_token ?? previousRefresh;
	if (!refreshToken) throw new Error('Google sent no refresh token.');
	// Treat the token as expired a minute early, so a request never starts with one about to lapse.
	return { accessToken: body.access_token, expires: now + (body.expires_in - 60) * 1000, refreshToken };
}

export class SignInExpired extends Error {
	constructor() {
		super('The Google sign-in has expired or was revoked. Sign in again.');
		this.name = 'SignInExpired';
	}
}
