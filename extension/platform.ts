import { browserFolder } from '#lib/core/browser-storage.ts';
import type { Platform } from '#lib/platform.ts';

/** The browser extension: bookmarks in the extension's own browser storage, shared by its side panel and manager tab. */
export const extensionPlatform: Platform = {
	kind: 'extension',
	folder: browserFolder
};
