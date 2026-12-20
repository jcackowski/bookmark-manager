import { browserFolder } from '#lib/core/browser-storage.ts';
import type { AppState } from '#lib/platform.ts';
import { testHook } from '#lib/ui/test-hook.ts';

/** The web app's test hook, loaded only by the dev server (`npm run dev`). It has no fake sign-in. */
export async function installTestHook(app: AppState): Promise<void> {
	(window as unknown as { __bm: unknown }).__bm = testHook({ lib: app.lib, sync: app.sync, folder: await browserFolder(), storage: localStorage });
}
