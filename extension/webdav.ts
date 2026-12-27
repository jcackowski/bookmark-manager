import { browser } from 'wxt/browser';
import type { WebDavAccount } from '#lib/core/webdav.ts';
import type { SyncConnector } from '#lib/platform.ts';
import { WEBDAV_KEY, webdavSync } from '#lib/ui/webdav.svelte.ts';
import { ALL_SITES } from './page-image.ts';

/** The match pattern for every address on a server; patterns leave the port out, which covers all of them. */
const serverPattern = (url: string) => `https://${new URL(url).hostname}/*`;

/**
 * WebDAV sync for the extension. With access to the person's server it can reach servers that turn web apps away, so
 * connecting asks the browser for access to that one. The account stays in the extension's local storage.
 */
export const extensionWebdav = (): SyncConnector =>
	webdavSync({
		fetch: fetch.bind(globalThis),
		store: {
			load: async () => ((await browser.storage.local.get(WEBDAV_KEY))[WEBDAV_KEY] as WebDavAccount | undefined) ?? null,
			save: (account) => browser.storage.local.set({ [WEBDAV_KEY]: account }),
			clear: () => browser.storage.local.remove(WEBDAV_KEY)
		},
		unreachable: "The server couldn't be reached. Check the address and that the server is running. If you took away this extension's access to the server, disconnect and connect again.",
		async allow(url) {
			if (!(await browser.permissions.request({ origins: [serverPattern(url)] }))) throw new Error(`The extension needs access to ${new URL(url).host} to sync with it. Connect again and choose Allow.`);
		},
		async release(url) {
			// Access to every site was given for page images, and stays.
			if (await browser.permissions.contains({ origins: ALL_SITES })) return;
			await browser.permissions.remove({ origins: [serverPattern(url)] }).catch(() => undefined);
		}
	});
