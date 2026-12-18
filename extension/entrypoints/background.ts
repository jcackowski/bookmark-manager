import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { pageReader, tabImage } from '../page-image.ts';
import { saveAndShow } from '../save.ts';
import { openSidePanel, openSidePanelOnToolbarClick } from '../side-panel.ts';

/** The toolbar button opens the side panel; the right-click menu and the save shortcut save straight to Unsorted. */
export default defineBackground(() => {
	openSidePanelOnToolbarClick().catch((e) => console.error('Could not set the side panel to open from the toolbar.', e));

	browser.runtime.onInstalled.addListener(() => {
		browser.contextMenus.create({ id: 'save-page', title: 'Save page to Bookmarks', contexts: ['page'] });
		browser.contextMenus.create({ id: 'save-link', title: 'Save link to Bookmarks', contexts: ['link'] });
	});

	/** Saves the tab's page with its preview image, read while the menu's or shortcut's activeTab grant holds. */
	async function saveTab(t: { id?: number; url?: string; title?: string } | undefined) {
		if (!t?.url) return;
		await saveAndShow({ url: t.url, title: t.title ?? '', image: await tabImage(t.id) }, t.id);
	}

	browser.contextMenus.onClicked.addListener((info, tab) => {
		if (info.menuItemId === 'save-page') void saveTab(tab);
		// Chrome doesn't give a link's text, so the linked page is read for its title and image when the optional leave
		// to read every site is given; otherwise the bookmark shows its address until it gets a title.
		if (info.menuItemId === 'save-link' && info.linkUrl) {
			const url = info.linkUrl;
			void pageReader.readPage(url).then(({ image, title }) => saveAndShow({ url, title, image }, tab?.id));
		}
	});

	browser.commands.onCommand.addListener((command, tab) => {
		if (command === 'open-side-panel' && tab?.windowId !== undefined) void openSidePanel(tab.windowId);
		if (command === 'save-page') {
			if (tab?.url) void saveTab(tab);
			else void browser.tabs.query({ active: true, lastFocusedWindow: true }).then(([t]) => saveTab(t));
		}
	});
});
