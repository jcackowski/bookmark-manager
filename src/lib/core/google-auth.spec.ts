import { describe, expect, it } from 'vitest';
import { authUrl, codeFrom, codeRequest, DRIVE_FILE_SCOPE, pkce, refreshRequest, tokensFrom, type GoogleClient } from '#lib/core/google-auth.ts';
import { SignInExpired } from '#lib/core/remote-error.ts';

const client: GoogleClient = { clientId: 'id.apps.googleusercontent.com', clientSecret: 'shh', redirectUri: 'https://abc.chromiumapp.org/' };

describe('pkce', () => {
	it('makes a base64url verifier and its SHA-256 challenge', async () => {
		const { verifier, challenge } = await pkce();
		expect(verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
		const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
		expect(challenge).toBe(Buffer.from(digest).toString('base64url'));
	});
});

describe('authUrl', () => {
	it('asks for a code, offline access and only drive.file, always offering a choice of account', () => {
		const q = new URL(authUrl(client, 'chal', 'st8', 'me@example.com')).searchParams;
		expect(Object.fromEntries(q)).toEqual({
			client_id: client.clientId,
			redirect_uri: client.redirectUri,
			response_type: 'code',
			scope: DRIVE_FILE_SCOPE,
			access_type: 'offline',
			prompt: 'select_account consent',
			code_challenge: 'chal',
			code_challenge_method: 'S256',
			state: 'st8',
			login_hint: 'me@example.com'
		});
	});
});

describe('codeFrom', () => {
	it('returns the code when the state matches', () => {
		expect(codeFrom('https://abc.chromiumapp.org/?state=st8&code=4%2Fxyz&scope=x', 'st8')).toBe('4/xyz');
	});
	it('refuses a cancelled sign-in, a wrong state and a missing code', () => {
		expect(() => codeFrom('https://abc.chromiumapp.org/?error=access_denied&state=st8', 'st8')).toThrow(/cancelled/);
		expect(() => codeFrom('https://abc.chromiumapp.org/?code=c&state=other', 'st8')).toThrow(/didn't match/);
		expect(() => codeFrom('https://abc.chromiumapp.org/?state=st8', 'st8')).toThrow(/no sign-in code/);
	});
});

describe('token requests', () => {
	it('builds the code and refresh requests', () => {
		expect(Object.fromEntries(codeRequest(client, 'c', 'v'))).toEqual({ client_id: client.clientId, client_secret: 'shh', redirect_uri: client.redirectUri, grant_type: 'authorization_code', code: 'c', code_verifier: 'v' });
		expect(Object.fromEntries(refreshRequest(client, 'r'))).toEqual({ client_id: client.clientId, client_secret: 'shh', grant_type: 'refresh_token', refresh_token: 'r' });
	});
});

describe('tokensFrom', () => {
	const now = 1_000_000;
	it('reads a first answer, expiring a minute early', () => {
		expect(tokensFrom({ access_token: 'a', expires_in: 3599, refresh_token: 'r', scope: DRIVE_FILE_SCOPE }, now)).toEqual({ accessToken: 'a', expires: now + 3539_000, refreshToken: 'r' });
	});
	it('keeps the old refresh token when a refresh answer has none', () => {
		expect(tokensFrom({ access_token: 'b', expires_in: 3599 }, now, 'r').refreshToken).toBe('r');
	});
	it('reports a revoked sign-in, a missing Drive grant and other refusals', () => {
		expect(() => tokensFrom({ error: 'invalid_grant' }, now, 'r')).toThrow(SignInExpired);
		expect(() => tokensFrom({ access_token: 'a', expires_in: 10, refresh_token: 'r', scope: 'openid' }, now)).toThrow(/Drive access was not granted/);
		expect(() => tokensFrom({ error: 'invalid_client', error_description: 'Unauthorized' }, now)).toThrow(/Unauthorized/);
		expect(() => tokensFrom({ access_token: 'a', expires_in: 10 }, now)).toThrow(/no refresh token/);
	});
});
