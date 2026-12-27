import { browser } from 'wxt/browser';
import { browserFolder } from '#lib/core/browser-storage.ts';
import type { AppState } from '#lib/platform.ts';
import { testHook } from '#lib/ui/test-hook.ts';
import { STORE_KEY } from './google.ts';

/**
 * The extension's test hook, loaded only by the e2e build (`npm run build:ext:e2e`): the shared hook, plus a fake
 * Google sign-in for `scripts/fake-drive-server.ts`, with `reset` also forgetting the sign-in.
 */
export async function installTestHook(app: AppState): Promise<void> {
	const base = testHook({ lib: app.lib, sync: app.sync, backups: app.backups, folder: await browserFolder(), storage: localStorage });
	(window as unknown as { __bm: unknown }).__bm = {
		...base,
		/** Stores a sign-in the fake Drive accepts: its token endpoint gives any refresh a new access token. */
		signInFake: () => browser.storage.local.set({ [STORE_KEY]: { accessToken: 'fake-start', expires: 0, refreshToken: 'fake-refresh' } }),
		async reset() {
			await base.reset();
			await browser.storage.local.clear();
		}
	};
}
