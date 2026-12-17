import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { saveAndShow } from '../save.ts';
import { openSidePanel, openSidePanelOnToolbarClick } from '../side-panel.ts';

/** The toolbar button opens the side panel; the right-click menu and the save shortcut save straight to Unsorted. */
export default defineBackground(() => {
	openSidePanelOnToolbarClick().catch((e) => console.error('Could not set the side panel to open from the toolbar.', e));

	browser.runtime.onInstalled.addListener(() => {
		browser.contextMenus.create({ id: 'save-page', title: 'Save page to Bookmarks', contexts: ['page'] });
		browser.contextMenus.create({ id: 'save-link', title: 'Save link to Bookmarks', contexts: ['link'] });
	});

	browser.contextMenus.onClicked.addListener((info, tab) => {
		if (info.menuItemId === 'save-page' && tab?.url) void saveAndShow({ url: tab.url, title: tab.title ?? '' }, tab.id);
		// Chrome doesn't give a link's text, so the bookmark shows its address until it gets a title.
		if (info.menuItemId === 'save-link' && info.linkUrl) void saveAndShow({ url: info.linkUrl, title: '' }, tab?.id);
	});

	browser.commands.onCommand.addListener((command, tab) => {
		if (command === 'open-side-panel' && tab?.windowId !== undefined) void openSidePanel(tab.windowId);
		if (command === 'save-page') {
			if (tab?.url) void saveAndShow({ url: tab.url, title: tab.title ?? '' }, tab.id);
			else
				void browser.tabs.query({ active: true, lastFocusedWindow: true }).then(([t]) => {
					if (t?.url) void saveAndShow({ url: t.url, title: t.title ?? '' }, t.id);
				});
		}
	});
});
