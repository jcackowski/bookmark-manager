import type { SyncConnector } from '#lib/platform.ts';
import { GIT_KEYS, gitSync } from '#lib/ui/git.svelte.ts';
import { extensionAccount, SERVER_UNREACHABLE, serverAccess } from './account.ts';

/**
 * Sync with a Git repository for the extension. GitHub's API lets any page call it, so only a Gitea or Forgejo server,
 * which usually doesn't, needs access from the browser.
 */
export const extensionGit = (): SyncConnector[] => [
	gitSync('github', { fetch: fetch.bind(globalThis), store: extensionAccount(GIT_KEYS.github), unreachable: "GitHub couldn't be reached. Check your connection and try again." }),
	gitSync('gitea', { fetch: fetch.bind(globalThis), store: extensionAccount(GIT_KEYS.gitea), unreachable: SERVER_UNREACHABLE, ...serverAccess })
];
