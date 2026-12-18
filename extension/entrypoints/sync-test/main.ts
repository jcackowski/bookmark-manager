import { createJson, findByName, readJson } from '#lib/core/drive.ts';
import { authUrl } from '#lib/core/google-auth.ts';
import { accessToken, googleClient, signIn, signOut, storedTokens } from '../../google.ts';

/** A plain page for trying sign-in and Drive by hand. It never shows tokens, only whether they exist. */

const TEST_FILE = 'bookmark-manager-sync-test.json';
const log = document.getElementById('log')!;
const say = (line: string) => {
	log.textContent += `${new Date().toLocaleTimeString()}  ${line}\n`;
};

const client = googleClient();
say(`Browser: ${navigator.userAgent.includes('Edg/') ? 'Microsoft Edge' : 'Chrome or another Chromium browser'}`);
say(`Redirect address: ${client?.redirectUri ?? '(no client)'}`);
if (client) say(`Sign-in asks for: prompt=${new URL(authUrl(client, 'x', 'x')).searchParams.get('prompt')}`);
say(client ? `Client: ${client.clientId.slice(0, 12)}… (secret ${client.clientSecret ? 'present' : 'missing'})` : 'No Google client in this build: set WXT_GOOGLE_CLIENT_ID and WXT_GOOGLE_CLIENT_SECRET.');
const t = await storedTokens();
say(t ? `Signed in: refresh token stored, access token ${Date.now() < t.expires ? 'valid' : 'lapsed'}.` : 'Not signed in.');

function step(id: string, run: () => Promise<string>) {
	document.getElementById(id)!.addEventListener('click', async () => {
		if (!client) return say('No Google client in this build.');
		// One step at a time: the browser allows only one sign-in window per extension.
		const buttons = [...document.querySelectorAll('button')];
		for (const b of buttons) b.disabled = true;
		try {
			say(await run());
		} catch (e) {
			say(`FAILED: ${(e as Error).message}`);
		} finally {
			for (const b of buttons) b.disabled = false;
		}
	});
}

step('sign-in', async () => {
	const tokens = await signIn(client!);
	return `Signed in. Refresh token: ${tokens.refreshToken ? 'received' : 'MISSING'}. Access token good for ${Math.round((tokens.expires - Date.now()) / 60000)} min.`;
});
step('refresh', async () => {
	await accessToken(client!, true);
	const tokens = await storedTokens();
	return `Refreshed. New access token good for ${Math.round((tokens!.expires - Date.now()) / 60000)} min.`;
});
step('write', async () => {
	const file = await createJson(fetch.bind(globalThis), await accessToken(client!), TEST_FILE, { app: 'bookmark-manager', test: true, written: new Date().toISOString(), browser: navigator.userAgent });
	return `Wrote ${file.name} (id ${file.id}) at ${file.modifiedTime}.`;
});
step('read', async () => {
	const token = await accessToken(client!);
	const files = await findByName(fetch.bind(globalThis), token, TEST_FILE);
	if (!files.length) return 'No test files visible to this client.';
	const first = (await readJson(fetch.bind(globalThis), token, files[0]!.id)) as { written?: string; browser?: string };
	return `Sees ${files.length} test file(s). Newest was written ${first.written} by ${first.browser?.includes('Edg/') ? 'Edge' : 'Chrome'}.`;
});
step('sign-out', async () => {
	await signOut();
	return 'Signed out (tokens removed from this extension).';
});
