import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { pageReader, tabPictures } from '../page-image.ts';
import { requestPanel } from '../panel-requests.ts';
import { isWebPage, saveAndShow } from '../save.ts';
import { openSidePanel, openSidePanelOnToolbarClick } from '../side-panel.ts';

/**
 * The toolbar button opens the side panel. The right-click menu and the save shortcut save straight to Unsorted and
 * open the side panel on the saved bookmark, ready to edit and file. On a page that can't be saved, the shortcut shows the
 * manager instead. The library shortcut opens the side panel on its Library tab.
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
		await saveAndShow({ url: t.url, title: t.title ?? '', ...(await tabPictures(t)) }, 'page', t.id, t.windowId);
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
			void pageReader.readPage(url).then(({ image, icon, title }) => saveAndShow({ url, title, image, icon }, 'link', tab?.id, tab?.windowId));
		}
	});

	/** Switches to the manager tab if one is open, or opens one. */
	async function showManager() {
		const url = browser.runtime.getURL('/manager.html');
		const open = (await browser.tabs.query({})).find((t) => t.url?.startsWith(url));
		if (open?.id === undefined) {
			await browser.tabs.create({ url });
			return;
		}
		await browser.tabs.update(open.id, { active: true });
		await browser.windows.update(open.windowId, { focused: true });
	}

	/** Saves the tab's page, or, on a page that can't be saved (a new tab, a browser page, the manager), shows the manager. */
	function saveOrShowManager(t: Parameters<typeof saveTab>[0]) {
		if (isWebPage(t?.url)) void saveTab(t);
		else showManager().catch((e) => console.error('Could not open the manager.', e));
	}

	/** Opens the side panel on its Library tab. Like `openFor`, it must run straight from the shortcut. */
	function openLibrary(windowId: number) {
		openSidePanel(windowId).catch((e) => console.error('Could not open the side panel.', e));
		requestPanel(windowId, { kind: 'library' }).catch((e) => console.error('Could not show the library.', e));
	}

	browser.commands.onCommand.addListener((command, tab) => {
		if (command === 'open-library' && tab?.windowId !== undefined) openLibrary(tab.windowId);
		if (command !== 'save-page') return;
		if (tab) {
			openFor(tab.url, tab.windowId);
			saveOrShowManager(tab);
		} else void browser.tabs.query({ active: true, lastFocusedWindow: true }).then(([t]) => saveOrShowManager(t));
	});
});
