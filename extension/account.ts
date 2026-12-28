import { browser } from 'wxt/browser';
import type { AccountStore } from '#lib/ui/account-store.ts';
import { ALL_SITES } from './page-image.ts';

/** What the extension's sync services with a form share: where the account is kept, and access to the server. */

/** An account under `key` in the extension's local storage. */
export const extensionAccount = <Account>(key: string): AccountStore<Account> => ({
	load: async () => ((await browser.storage.local.get(key))[key] as Account | undefined) ?? null,
	save: (account) => browser.storage.local.set({ [key]: account }),
	clear: () => browser.storage.local.remove(key)
});

/** The match pattern for every address on a server; patterns leave the port out, which covers all of them. */
const serverPattern = (url: string) => `https://${new URL(url).hostname}/*`;

/** Access to the person's server, which reaches ones that turn web apps away. The browser is asked for that one only. */
export const serverAccess = {
	async allow(url: string): Promise<void> {
		if (!(await browser.permissions.request({ origins: [serverPattern(url)] }))) throw new Error(`The extension needs access to ${new URL(url).host} to sync with it. Connect again and choose Allow.`);
	},
	async release(url: string): Promise<void> {
		// Access to every site was given for page images, and stays.
		if (await browser.permissions.contains({ origins: ALL_SITES })) return;
		await browser.permissions.remove({ origins: [serverPattern(url)] }).catch(() => undefined);
	}
};

/** What to say when the server doesn't answer. */
export const SERVER_UNREACHABLE = "The server couldn't be reached. Check the address and that the server is running. If you took away this extension's access to the server, disconnect and connect again.";
