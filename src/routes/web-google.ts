import { goto } from '$app/navigation';
import { GOOGLE_CLIENT_ID } from '$app/env/public';
import { DRIVE_PLACES, driveStore } from '#lib/core/drive-store.ts';
import { TOKEN_PATH } from '#lib/core/token-swap.ts';
import { webSignIn } from '#lib/core/web-sign-in.ts';
import type { SyncConnector } from '#lib/platform.ts';

/**
 * Google Drive sync for the web app, when the build has a Google client ID; otherwise none. Sign-in leaves the page
 * for Google, which sends the person back to the app's root with a code; the token-swap function does the rest.
 */
export function googleDriveSync(): SyncConnector | undefined {
	if (!GOOGLE_CLIENT_ID) return undefined;
	const signIn = webSignIn(
		{ clientId: GOOGLE_CLIENT_ID, redirectUri: new URL('/', location.origin).href },
		{ fetch: fetch.bind(globalThis), session: sessionStorage, local: localStorage, go: (url) => location.assign(url), now: Date.now, endpoint: TOKEN_PATH }
	);
	return {
		service: 'Google Drive',
		id: 'google-drive',
		places: DRIVE_PLACES,
		connected: async () => signIn.connected(),
		connect: async () => {
			await signIn.begin();
			// The page is on its way to Google: nothing more happens here.
			await new Promise(() => {});
		},
		resume: async () => {
			const answer = location.href;
			if (!signIn.isAnswer(answer)) return false;
			// The code is single-use, but it shouldn't stay in the address bar or the history either.
			await goto(location.pathname, { replace: true, shallow: true });
			await signIn.finish(answer);
			return true;
		},
		disconnect: () => signIn.signOut(),
		remote: () => driveStore(fetch.bind(globalThis), () => signIn.accessToken()),
		renew: async () => {
			await signIn.accessToken(true);
		}
	};
}
