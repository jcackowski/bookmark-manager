import { browserFolder } from '#lib/core/browser-storage.ts';
import type { Platform } from '#lib/platform.ts';

/** The web app (PWA): bookmarks in this site's browser storage. */
export const webPlatform: Platform = {
	kind: 'web',
	folder: browserFolder
};
