import type { Fetch } from '#lib/core/drive.ts';
import { gitHost, repoAddress, type GitAccount, type GitKind } from '#lib/core/git-host.ts';
import { checkRepo, gitPlaces, gitStore } from '#lib/core/git-store.ts';
import type { ServerWords, SyncConnector } from '#lib/platform.ts';
import type { AccountStore } from '#lib/ui/account-store.ts';

/** Sync with a repository on GitHub, or on a Gitea or Forgejo server, joined with its address and a token. */

/** Where each kind's account is kept on the device. */
export const GIT_KEYS: Record<GitKind, string> = { github: 'github-account', gitea: 'gitea-account' };
/** How long connecting waits for each answer: someone is watching, and the address may be wrong. */
const CONNECT_MS = 20_000;

export interface GitDeps {
	fetch: Fetch;
	store: AccountStore<GitAccount>;
	/** What to say when the host can't be reached. */
	unreachable: string;
	/** A note for the form on what this build can connect to. */
	note?: string;
	/** Asks the browser for access to the server, straight from the click; throws when it's refused. */
	allow?(url: string): Promise<void>;
	/** Gives that access back. */
	release?(url: string): Promise<void>;
}

const NEW_TOKEN = `https://github.com/settings/personal-access-tokens/new?${new URLSearchParams({ name: 'Bookmark Manager', description: 'Syncs bookmarks to one repository', expires_in: '366', contents: 'write' })}`;
const KEPT = "It's kept on this device, unencrypted, until you disconnect.";

const SERVICE: Record<GitKind, string> = { github: 'GitHub', gitea: 'Gitea or Forgejo' };
const WORDS: Record<GitKind, ServerWords> = {
	github: {
		address: 'Repository',
		addressHint: 'A private repository you made for your bookmarks, such as ann/bookmarks. It can be empty.',
		addressKept: 'To use another repository, go back and disconnect first.',
		user: false,
		secret: 'Token',
		secretHint: `Make a fine-grained token for only that repository, with Contents set to Read and write. ${KEPT}`,
		secretLink: { text: 'Make a token on GitHub', url: NEW_TOKEN },
		expired: "GitHub didn't accept the saved token. It may have expired. Sign in again with a new one to keep syncing."
	},
	gitea: {
		address: 'Repository address',
		addressHint: 'A private repository you made for your bookmarks, such as https://git.example.com/ann/bookmarks. It can be empty.',
		addressKept: 'To use another repository, go back and disconnect first.',
		user: false,
		secret: 'Token',
		secretHint: `Make one on the server, in your settings under Applications, with read and write access to repositories. ${KEPT}`,
		expired: "The server didn't accept the saved token. Sign in again with a new one to keep syncing."
	}
};

export function gitSync(kind: GitKind, { fetch, store, unreachable, note, allow, release }: GitDeps): SyncConnector {
	/** The repository connected, for wording and the form; requests read the store, which other pages share. */
	let known = $state.raw<string | null>(null);
	const learn = (account: GitAccount | null) => {
		known = account?.url ?? null;
		return account;
	};
	const stored = async () => {
		const account = await store.load();
		if (!account) throw new Error('Not connected to a repository.');
		return account;
	};
	return {
		service: SERVICE[kind],
		id: kind,
		get places() {
			return gitPlaces(kind, known);
		},
		server: {
			words: WORDS[kind],
			note,
			get known() {
				return known === null ? null : { address: known, user: '' };
			}
		},
		connected: async () => learn(await store.load()) !== null,
		async connect(login) {
			const url = repoAddress(kind, login?.address ?? '');
			const token = login?.password.trim() ?? '';
			if (!token) throw new Error('Enter the token.');
			if (!/^[\x21-\x7e]+$/.test(token)) throw new Error("That isn't a token: it can't have spaces or special letters in it. Copy it again.");
			const account = { url, token };
			// First, since the browser only asks straight from a click.
			await allow?.(url);
			await checkRepo(gitHost(kind, fetch, async () => account, { unreachable, timeout: CONNECT_MS }), url);
			await store.save(account);
			learn(account);
		},
		async disconnect() {
			const account = await store.load();
			await store.clear();
			learn(null);
			if (account) await release?.(account.url);
		},
		remote: () => gitStore(gitHost(kind, fetch, stored, { unreachable })),
		/** A token can't be renewed; another page may have saved a new one. */
		renew: async () => {
			learn(await store.load());
		}
	};
}
