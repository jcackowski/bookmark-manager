import { browser } from 'wxt/browser';
import { browserFolder } from '#lib/core/browser-storage.ts';
import { browserCoordinator } from '#lib/core/coordinate.ts';
import { savePage } from '#lib/core/library.ts';
import { loadLibrary, saveChange } from '#lib/core/store.ts';
import { UNSORTED_ID } from '#lib/core/types.ts';
import type { Page } from '#lib/platform.ts';
import { requestPanel } from './panel-requests.ts';

/*
 * Saving a link from the background (the right-click menu): straight to Unsorted, with a mark on the toolbar button for
 * feedback, and a note for the side panel (opened by the same click), which shows the bookmark to edit. The manager tab
 * hears about the save like any other. The page in view is saved in the side panel, once a folder is chosen.
 */

const coordinator = browserCoordinator('bookmark-manager');

export type SaveResult = 'saved' | 'exists' | 'not-a-web-page';

/** Whether a page can be saved: only web pages can. */
export const isWebPage = (url: string | undefined): url is string => !!url && /^https?:/i.test(url);

/** The save under way, which the next one waits for. */
let saving: Promise<unknown> = Promise.resolve();

/**
 * Saves a linked page to Unsorted; `id` is the new bookmark, or the one that already had the address. Saves run one at a
 * time, so saving a link twice finds the first save's bookmark rather than making another.
 */
export function saveToUnsorted(page: Page): Promise<{ result: SaveResult; id?: string }> {
	const run = saving.then(() => saveOne(page));
	saving = run.catch(() => {});
	return run;
}

async function saveOne(page: Page): Promise<{ result: SaveResult; id?: string }> {
	if (!isWebPage(page.url)) return { result: 'not-a-web-page' };
	const folder = await browserFolder();
	const { library } = await loadLibrary(folder);
	const id = crypto.randomUUID();
	const { change, existing } = savePage(library, page, UNSORTED_ID, new Date().toISOString(), id);
	if (existing) return { result: 'exists', id: existing.id };
	await saveChange(folder, coordinator, change);
	return { result: 'saved', id };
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

/** Saves a linked page and shows how it went, on the toolbar button and, given its window, in the side panel. */
export async function saveAndShow(page: Page, tabId: number | undefined, windowId: number | undefined): Promise<void> {
	try {
		const { result, id } = await saveToUnsorted(page);
		await showResult(tabId, result);
		if (windowId !== undefined && id && result !== 'not-a-web-page') await requestPanel(windowId, { kind: result, id });
	} catch (e) {
		console.error('Saving from the background failed.', e);
		await showResult(tabId, 'failed');
		if (windowId !== undefined) await requestPanel(windowId, { kind: 'failed' });
	}
}
