import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { pageReader, tabPictures } from '../page-image.ts';
import { isWebPage, saveAndShow } from '../save.ts';
import { openSidePanel, openSidePanelOnToolbarClick } from '../side-panel.ts';

/**
 * The toolbar button opens the side panel. The right-click menu and the save shortcut save straight to Unsorted and
 * open the side panel on the saved bookmark, ready to edit and file.
 */
export default defineBackground(() => {
	openSidePanelOnToolbarClick().catch((e) => console.error('Could not set the side panel to open from the toolbar.', e));

	browser.runtime.onInstalled.addListener(() => {
		browser.contextMenus.create({ id: 'save-page', title: 'Save page to Bookmarks', contexts: ['page'] });
		browser.contextMenus.create({ id: 'save-link', title: 'Save link to Bookmarks', contexts: ['link'] });
	});

	/**
	 * Opens the side panel for a save of `url`, when it can be saved. It must run straight from the click or shortcut,
	 * before anything is awaited, or the browser refuses.
	 */
	function openFor(url: string | undefined, windowId: number | undefined) {
		if (!isWebPage(url) || windowId === undefined) return;
		openSidePanel(windowId).catch((e) => console.error('Could not open the side panel.', e));
	}

	/** Saves the tab's page with its preview image and icon, read while the menu's or shortcut's activeTab grant holds. */
	async function saveTab(t: { id?: number; url?: string; title?: string; favIconUrl?: string; windowId?: number } | undefined) {
		if (!t?.url) return;
		await saveAndShow({ url: t.url, title: t.title ?? '', ...(await tabPictures(t)) }, t.id, t.windowId);
	}

	browser.contextMenus.onClicked.addListener((info, tab) => {
		if (info.menuItemId === 'save-page') {
			openFor(tab?.url, tab?.windowId);
			void saveTab(tab);
		}
		// Chrome doesn't give a link's text, so the linked page is read for its title and pictures when the optional leave
		// to read every site is given; otherwise the bookmark shows its address until it gets a title.
		if (info.menuItemId === 'save-link' && info.linkUrl) {
			const url = info.linkUrl;
			openFor(url, tab?.windowId);
			void pageReader.readPage(url).then(({ image, icon, title }) => saveAndShow({ url, title, image, icon }, tab?.id, tab?.windowId));
		}
	});

	browser.commands.onCommand.addListener((command, tab) => {
		if (command === 'open-side-panel' && tab?.windowId !== undefined) void openSidePanel(tab.windowId);
		if (command === 'save-page') {
			openFor(tab?.url, tab?.windowId);
			if (tab?.url) void saveTab(tab);
			else void browser.tabs.query({ active: true, lastFocusedWindow: true }).then(([t]) => saveTab(t));
		}
	});
});
