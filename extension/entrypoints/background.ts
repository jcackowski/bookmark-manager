import { browser } from 'wxt/browser';
import { defineBackground } from 'wxt/utils/define-background';
import { pageReader, tabPictures } from '../page-image.ts';
import { requestPanel } from '../panel-requests.ts';
import { isWebPage, saveAndShow, showResult } from '../save.ts';
import { openSidePanel, openSidePanelOnToolbarClick } from '../side-panel.ts';

/** An open tab, as far as saving its page needs it. */
type Tab = { id?: number; url?: string; title?: string; favIconUrl?: string; windowId?: number };

/** How long the side panel waits for a page's pictures before it's asked to show the page, in ms. */
const PICTURES_WAIT = 300;

/**
 * The toolbar button opens the side panel. For the page in view, the right-click menu and the save shortcut open it on
 * the Save tab, where choosing a folder saves the page. A link is saved straight to Unsorted, and the side panel opens on
 * its bookmark. On a page that can't be saved, the shortcut shows the manager instead. The library shortcut opens the
 * side panel on its Library tab.
 */
export default defineBackground(() => {
	openSidePanelOnToolbarClick().catch((e) => console.error('Could not set the side panel to open from the toolbar.', e));

	browser.runtime.onInstalled.addListener(() => {
		browser.contextMenus.create({ id: 'save-page', title: 'Save page to Bookmarks', contexts: ['page'] });
		browser.contextMenus.create({ id: 'save-link', title: 'Save link to Bookmarks', contexts: ['link'] });
	});

	/**
	 * Opens the side panel on the tab's page, to choose a folder for it. It must run straight from the click or shortcut,
	 * before anything is awaited, or the browser refuses.
	 */
	async function choosePageFolder(t: Tab) {
		if (!isWebPage(t.url) || t.windowId === undefined) return;
		const { id, url, windowId } = t;
		try {
			await openSidePanel(windowId);
			const page = { url, title: t.title ?? '' };
			// Read here, while the menu's or shortcut's activeTab grant holds. A page still loading can keep them waiting.
			const pictures = tabPictures(t);
			const early = await Promise.race([pictures, new Promise<undefined>((done) => setTimeout(done, PICTURES_WAIT))]);
			await requestPanel(windowId, { kind: 'choose', page: { ...page, ...early } });
			if (!early) await requestPanel(windowId, { kind: 'pictures', page: { ...page, ...(await pictures) } });
		} catch (e) {
			console.error('Could not open the side panel to save the page.', e);
			await showResult(id, 'failed');
		}
	}

	browser.contextMenus.onClicked.addListener((info, tab) => {
		if (info.menuItemId === 'save-page' && tab) void choosePageFolder(tab);
		// Chrome doesn't give a link's text, so the linked page is read for its title and pictures when the optional leave
		// to read every site is given; otherwise the bookmark shows its address until it gets a title.
		if (info.menuItemId === 'save-link' && info.linkUrl) {
			const url = info.linkUrl;
			if (isWebPage(url) && tab?.windowId !== undefined) openSidePanel(tab.windowId).catch((e) => console.error('Could not open the side panel.', e));
			void pageReader.readPage(url).then(({ image, icon, title }) => saveAndShow({ url, title, image, icon }, tab?.id, tab?.windowId));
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

	/** Asks for a folder for the tab's page, or, on one that can't be saved (a new tab, a browser page, the manager), shows the manager. */
	function saveOrShowManager(t: Tab | undefined) {
		if (t && isWebPage(t.url)) void choosePageFolder(t);
		else showManager().catch((e) => console.error('Could not open the manager.', e));
	}

	/** Opens the side panel on its Library tab. Like `choosePageFolder`, it must run straight from the shortcut. */
	function openLibrary(windowId: number) {
		openSidePanel(windowId).catch((e) => console.error('Could not open the side panel.', e));
		requestPanel(windowId, { kind: 'library' }).catch((e) => console.error('Could not show the library.', e));
	}

	browser.commands.onCommand.addListener((command, tab) => {
		if (command === 'open-library' && tab?.windowId !== undefined) openLibrary(tab.windowId);
		if (command !== 'save-page') return;
		if (tab) saveOrShowManager(tab);
		else void browser.tabs.query({ active: true, lastFocusedWindow: true }).then(([t]) => saveOrShowManager(t));
	});
});
