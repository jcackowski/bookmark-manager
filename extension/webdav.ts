import type { SyncConnector } from '#lib/platform.ts';
import { WEBDAV_KEY, webdavSync } from '#lib/ui/webdav.svelte.ts';
import { extensionAccount, SERVER_UNREACHABLE, serverAccess } from './account.ts';

/** WebDAV sync for the extension, with access to the person's server. The account stays in the extension's local storage. */
export const extensionWebdav = (): SyncConnector => webdavSync({ fetch: fetch.bind(globalThis), store: extensionAccount(WEBDAV_KEY), unreachable: SERVER_UNREACHABLE, ...serverAccess });
