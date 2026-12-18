import { browser } from 'wxt/browser';
import { browserFolder } from '#lib/core/browser-storage.ts';
import type { Platform } from '#lib/platform.ts';
import { googleDriveSync } from './sync.ts';

const sync = googleDriveSync();

/** The extension's manager tab: bookmarks in the extension's own browser storage, shared with its side panel. */
export const managerPlatform: Platform = {
	kind: 'extension',
	folder: browserFolder,
	sync
};

/** The extension's side panel: the same storage, plus the page in view in this window and a way to the manager. */
export const sidePanelPlatform: Platform = {
	kind: 'extension',
	folder: browserFolder,
	sync,
	beside: {
		async currentPage() {
			const [tab] = await browser.tabs.query({ active: true, currentWindow: true });
			return tab?.url ? { url: tab.url, title: tab.title ?? '' } : null;
		},
		watch(onChange) {
			const activated = () => onChange();
			const updated = (_id: number, info: { url?: string; title?: string }, tab: { active: boolean }) => {
				if (tab.active && (info.url !== undefined || info.title !== undefined)) onChange();
			};
			browser.tabs.onActivated.addListener(activated);
			browser.tabs.onUpdated.addListener(updated);
			return () => {
				browser.tabs.onActivated.removeListener(activated);
				browser.tabs.onUpdated.removeListener(updated);
			};
		}
	},
	openManager() {
		void browser.tabs.create({ url: browser.runtime.getURL('/manager.html') });
	}
};
