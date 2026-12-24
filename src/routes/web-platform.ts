import { goto } from '$app/navigation';
import { updated } from '$app/state';
import { browserFolder } from '#lib/core/browser-storage.ts';
import { sharedPage } from '#lib/core/shared-page.ts';
import type { Platform } from '#lib/platform.ts';
import { testDestinations } from '#lib/ui/test-destinations.ts';
import { googleDriveSync } from './web-google.ts';

/** The web app (PWA): bookmarks in this site's browser storage, synced to Google Drive when the build has a client. */
export const webPlatform: Platform = {
	kind: 'web',
	folder: browserFolder,
	pushHistory: () => void goto(location.href, { shallow: true, state: {} }),
	sync: [googleDriveSync() ?? [], import.meta.env.DEV ? testDestinations(localStorage) : []].flat(),
	// SvelteKit compares its version with the site's every hour and when the page comes back into view.
	update: {
		get ready() {
			return updated.current;
		},
		reload: () => location.reload()
	},
	// The test hook, under the dev server only; builds leave out the check and the import.
	testHook: import.meta.env.DEV ? (app) => void import('./e2e.ts').then((m) => m.installTestHook(app)) : undefined,
	async takeShared() {
		if (location.pathname !== SHARE_PATH) return undefined;
		const q = new URLSearchParams(location.search);
		const page = sharedPage({ url: q.get('url'), text: q.get('text'), title: q.get('title') });
		// Back to the app's own address, so a reload doesn't save the page again.
		await goto('/', { replace: true, shallow: true });
		return page;
	}
};

/** Where shared pages arrive: the manifest's share target, a relay app or an iOS Shortcut open it with url, text and title. */
export const SHARE_PATH = '/add';
