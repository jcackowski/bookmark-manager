import type { Fetch } from '#lib/core/drive.ts';
import { checkFolder, webdavPlaces, webdavStore } from '#lib/core/webdav-store.ts';
import { folderAddress, webdav, type WebDavAccount } from '#lib/core/webdav.ts';
import type { ServerWords, SyncConnector } from '#lib/platform.ts';
import type { AccountStore } from '#lib/ui/account-store.ts';

/** Sync with a folder on a WebDAV server, joined with its address, a username and a password. */

export const WEBDAV_KEY = 'webdav-account';
/** How long connecting waits for each answer: someone is watching, and the address may be wrong. */
const CONNECT_MS = 20_000;

export interface WebDavDeps {
	fetch: Fetch;
	store: AccountStore<WebDavAccount>;
	/** What to say when the server can't be reached. */
	unreachable: string;
	/** A note for the form on what this build can connect to. */
	note?: string;
	/** Asks the browser for access to the server, straight from the click; throws when it's refused. */
	allow?(url: string): Promise<void>;
	/** Gives that access back. */
	release?(url: string): Promise<void>;
}

const WORDS: ServerWords = {
	address: 'Folder address',
	addressHint: 'A folder that already exists on the server, such as https://cloud.example.com/remote.php/dav/files/ann/Bookmarks/. In Nextcloud, the start of it is in Files, under Files settings.',
	addressKept: 'To use another folder, go back and disconnect first.',
	user: true,
	secret: 'Password',
	secretHint: "Use an app password if your server offers them: you can cancel it there without changing your own. It's kept on this device, unencrypted, until you disconnect.",
	expired: "The server didn't accept the saved username or password. Sign in again to keep syncing."
};

export function webdavSync({ fetch, store, unreachable, note, allow, release }: WebDavDeps): SyncConnector {
	/** Who's connected and where, for wording and the form; requests read the store, which other pages share. */
	let known = $state.raw<{ address: string; user: string } | null>(null);
	const learn = (account: WebDavAccount | null) => {
		known = account && { address: account.url, user: account.user };
		return account;
	};
	const stored = async () => {
		const account = await store.load();
		if (!account) throw new Error('Not connected to a WebDAV server.');
		return account;
	};
	return {
		service: 'WebDAV',
		id: 'webdav',
		get places() {
			return webdavPlaces(known?.address ?? null);
		},
		server: {
			words: WORDS,
			note,
			get known() {
				return known;
			}
		},
		connected: async () => learn(await store.load()) !== null,
		async connect(login) {
			if (!login) throw new Error('Enter the address, username and password.');
			const url = folderAddress(login.address);
			const user = login.user.trim();
			if (!user || !login.password) throw new Error('Enter the username and password.');
			if (user.includes(':')) throw new Error("A username can't have a colon in it.");
			const account = { url, user, password: login.password };
			// First, since the browser only asks straight from a click.
			await allow?.(url);
			await checkFolder(webdav(fetch, async () => account, { unreachable, timeout: CONNECT_MS }), crypto.randomUUID().slice(0, 8));
			await store.save(account);
			learn(account);
		},
		async disconnect() {
			const account = await store.load();
			await store.clear();
			learn(null);
			if (account) await release?.(account.url);
		},
		remote: () => webdavStore(webdav(fetch, stored, { unreachable })),
		/** A password can't be renewed; another page may have saved a new one. */
		renew: async () => {
			learn(await store.load());
		}
	};
}
