import { browserFolder } from '#lib/core/browser-storage.ts';
import { placeholderExport } from '#lib/core/placeholder.ts';
import type { AppState } from '#lib/platform.ts';
import { testHook } from '#lib/ui/test-hook.ts';

/**
 * The web app's test hook, loaded only by the dev server (`npm run dev`). It has no fake sign-in. In placeholder mode
 * (`npm run dev:placeholder`) it also fills an empty library with the placeholder bookmarks, unless the app has sync,
 * since made-up bookmarks would then reach every device.
 */
export async function installTestHook(app: AppState): Promise<void> {
	const hook = testHook({ lib: app.lib, sync: app.sync, backups: app.backups, folder: await browserFolder(), storage: localStorage });
	(window as unknown as { __bm: unknown }).__bm = hook;
	if (import.meta.env.MODE === 'placeholder' && !app.sync && app.lib.library.bookmarks.size === 0) {
		await hook.seed(placeholderExport(new Date().toISOString()));
	}
}
