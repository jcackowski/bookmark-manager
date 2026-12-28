import { browser } from 'wxt/browser';
import { browserFolder } from '#lib/core/browser-storage.ts';
import type { Platform } from '#lib/platform.ts';
import { testDestinations } from '#lib/ui/test-destinations.ts';
import { extensionGit } from './git.ts';
import { pageReader, tabPictures } from './page-image.ts';
import { watchRequests } from './panel-requests.ts';
import { googleDriveSync } from './sync.ts';
import { extensionWebdav } from './webdav.ts';

const sync = [googleDriveSync() ?? [], extensionGit(), extensionWebdav(), import.meta.env.MODE === 'e2e' ? testDestinations(localStorage) : []].flat();

const pushHistory = () => history.pushState(null, '');

/** The test hook, in the e2e build only (`npm run build:ext:e2e`); every other build leaves out the check and the import. */
const testHook: Platform['testHook'] = import.meta.env.MODE === 'e2e' ? (app) => void import('./e2e.ts').then((m) => m.installTestHook(app)) : undefined;

/** The extension's manager tab: bookmarks in the extension's own browser storage, shared with its side panel. */
export const managerPlatform: Platform = {
	kind: 'extension',
	folder: browserFolder,
	pushHistory,
	pages: pageReader,
	sync,
	testHook
};

/** The extension's side panel: the same storage, plus the page in view in this window and a way to the manager. */
export const sidePanelPlatform: Platform = {
	kind: 'extension',
	folder: browserFolder,
	pushHistory,
	pages: pageReader,
	sync,
	testHook,
	beside: {
		async currentPage() {
			const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
			// The side panel gets no activeTab grant, so its image needs the leave to read every site; the icon the
			// browser shows for the tab doesn't.
			return tab?.url ? { url: tab.url, title: tab.title ?? '', ...(await tabPictures(tab)) } : null;
		},
		watch(onChange) {
			const activated = () => onChange();
			const updated = (_id: number, info: { url?: string; title?: string; favIconUrl?: string }, tab: { active: boolean }) => {
				if (tab.active && (info.url !== undefined || info.title !== undefined || info.favIconUrl !== undefined)) onChange();
			};
			browser.tabs.onActivated.addListener(activated);
			browser.tabs.onUpdated.addListener(updated);
			return () => {
				browser.tabs.onActivated.removeListener(activated);
				browser.tabs.onUpdated.removeListener(updated);
			};
		},
		watchRequests
	},
	openManager(at) {
		const hash = typeof at === 'string' ? `#${at}` : at ? `#folder=${encodeURIComponent(at.folder)}` : '';
		void browser.tabs.create({ url: browser.runtime.getURL('/manager.html') + hash });
	}
};
