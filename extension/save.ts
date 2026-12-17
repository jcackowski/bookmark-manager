import { browser } from 'wxt/browser';
import { browserFolder } from '#lib/core/browser-storage.ts';
import { browserCoordinator } from '#lib/core/coordinate.ts';
import { savePage } from '#lib/core/library.ts';
import { loadLibrary, saveChange } from '#lib/core/store.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';
import type { Page } from '#lib/platform.ts';

/*
 * Saving from the background (the right-click menu and the shortcut): straight to Unsorted, with a mark on the
 * toolbar button for feedback. The side panel and manager tab hear about the save like any other.
 */

const coordinator = browserCoordinator('bookmark-manager');

export type SaveResult = 'saved' | 'exists' | 'not-a-web-page';

export async function saveToUnsorted(page: Page): Promise<SaveResult> {
	if (!/^https?:/i.test(page.url)) return 'not-a-web-page';
	const folder = await browserFolder();
	const { library } = await loadLibrary(folder);
	const { change, existing } = savePage(library, page, UNSORTED_ID, new Date().toISOString(), crypto.randomUUID());
	if (existing) return 'exists';
	await saveChange(folder, coordinator, change);
	return 'saved';
}

const FEEDBACK: Record<SaveResult, { text: string; title: string }> = {
	saved: { text: '✓', title: 'Saved to Unsorted' },
	exists: { text: '✓', title: 'Already saved' },
	'not-a-web-page': { text: '!', title: 'Only web pages (http and https) can be saved' }
};

/** Shows the result on the toolbar button of the tab it was saved from for a few seconds. */
export async function showResult(tabId: number | undefined, result: SaveResult | 'failed'): Promise<void> {
	const f = result === 'failed' ? { text: '!', title: "Couldn't save this page" } : FEEDBACK[result];
	const ok = result === 'saved' || result === 'exists';
	await browser.action.setBadgeBackgroundColor({ color: ok ? '#1d5c8f' : '#a8262f', tabId });
	await browser.action.setBadgeText({ text: f.text, tabId });
	await browser.action.setTitle({ title: f.title, tabId });
	setTimeout(() => {
		void browser.action.setBadgeText({ text: '', tabId });
		void browser.action.setTitle({ title: 'Open Bookmarks', tabId });
	}, 4000);
}

/** Saves a page and shows how it went. */
export async function saveAndShow(page: Page, tabId: number | undefined): Promise<void> {
	try {
		await showResult(tabId, await saveToUnsorted(page));
	} catch (e) {
		console.error('Saving from the background failed.', e);
		await showResult(tabId, 'failed');
	}
}
