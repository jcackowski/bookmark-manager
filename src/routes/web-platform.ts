import { goto } from '$app/navigation';
import { updated } from '$app/state';
import { browserFolder } from '#lib/core/browser-storage.ts';
import { sharedPage } from '#lib/core/shared-page.ts';
import type { Platform } from '#lib/platform.ts';
import { testDestinations } from '#lib/ui/test-destinations.ts';
import { localAccount, webdavSync } from '#lib/ui/webdav.svelte.ts';
import { googleDriveSync } from './web-google.ts';

const webdav = webdavSync({
	fetch: fetch.bind(globalThis),
	store: localAccount(localStorage),
	unreachable: "The server couldn't be reached. Check the address and your connection. If both are right, the server may not allow web apps to connect (a setting called CORS). The browser extension can connect to those servers.",
	note: "Many servers don't let web apps connect, including Nextcloud as it's usually set up. On a computer, the browser extension can connect to those. On a phone, the server has to be set to allow it."
});

/** The web app (PWA): bookmarks in this site's browser storage, synced to Google Drive when the build has a client, or to a WebDAV server. */
export const webPlatform: Platform = {
	kind: 'web',
	folder: browserFolder,
	pushHistory: () => void goto(location.href, { shallow: true, state: {} }),
	sync: [googleDriveSync() ?? [], webdav, import.meta.env.DEV ? testDestinations(localStorage) : []].flat(),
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
