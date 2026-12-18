import { browserFolder } from '#lib/core/browser-storage.ts';
import type { Platform } from '#lib/platform.ts';
import { googleDriveSync } from './web-google.ts';

/** The web app (PWA): bookmarks in this site's browser storage, synced to Google Drive when the build has a client. */
export const webPlatform: Platform = {
	kind: 'web',
	folder: browserFolder,
	sync: googleDriveSync()
};
