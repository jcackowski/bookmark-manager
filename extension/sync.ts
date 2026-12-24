import { DRIVE_PLACES, driveStore } from '#lib/core/drive-store.ts';
import type { SyncConnector } from '#lib/platform.ts';
import { accessToken, googleClient, signIn, signOut, storedTokens } from './google.ts';

/** Google Drive sync for the extension, when the build has a Google client; otherwise none. */
export function googleDriveSync(): SyncConnector | undefined {
	const client = googleClient();
	if (!client) return undefined;
	return {
		service: 'Google Drive',
		id: 'google-drive',
		places: DRIVE_PLACES,
		connected: async () => (await storedTokens()) !== null,
		connect: async () => {
			await signIn(client);
		},
		disconnect: signOut,
		remote: () => driveStore(fetch.bind(globalThis), () => accessToken(client)),
		renew: async () => {
			await accessToken(client, true);
		}
	};
}
