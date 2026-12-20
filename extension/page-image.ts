import { browser } from 'wxt/browser';
import { absoluteImage, bestIcon, findPageIcon, findPageImage, findPageTitle, HEAD_LIMIT, type IconLink } from '#lib/core/page-image.ts';
import type { PageFound, PageReader } from '#lib/platform.ts';

/*
 * Reading pages' preview images and icons (and, for pages fetched, their titles). An open tab is read in place
 * (`scripting`), which needs access to its site: the `activeTab` grant that the right-click menu and the shortcut give,
 * or the optional leave to read every site, which the side panel and finding images for older bookmarks need. Without
 * access a tab still gives the icon the browser shows for it (`favIconUrl`, from the `tabs` permission); otherwise
 * these give '' and the bookmark shows a letter tile.
 */

/** The optional host permissions (see `optional_host_permissions` in wxt.config.ts). */
export const ALL_SITES = ['https://*/*', 'http://*/*'];

/** An open tab, as far as reading its pictures needs it. */
interface TabLike {
	id?: number;
	url?: string;
	favIconUrl?: string;
}

/**
 * The open tab's preview image and site icon, read from its document; each '' when there's none. Without access to
 * the page, the icon is the one the browser shows for the tab, when that's a web address.
 */
export async function tabPictures(tab: TabLike | undefined): Promise<{ image: string; icon: string }> {
	const shown = tab?.favIconUrl && tab.url ? absoluteImage(tab.favIconUrl, tab.url) : '';
	if (tab?.id === undefined) return { image: '', icon: shown };
	try {
		const [result] = await browser.scripting.executeScript({
			target: { tabId: tab.id },
			// Runs in the page: the same tags as findPageImage and findPageIcon, read from the live document.
			func: () => {
				const names = ['og:image:secure_url', 'og:image:url', 'og:image', 'twitter:image', 'twitter:image:src'];
				let image = '';
				for (const n of names) {
					image = document.querySelector(`meta[property="${n}" i], meta[name="${n}" i]`)?.getAttribute('content') ?? '';
					if (image) break;
				}
				image ||= document.querySelector('link[rel="image_src" i]')?.getAttribute('href') ?? '';
				const links = [...document.querySelectorAll('link[rel][href]')].map((l) => ({
					rel: l.getAttribute('rel') ?? '',
					href: l.getAttribute('href') ?? '',
					sizes: l.getAttribute('sizes') ?? ''
				}));
				return { image, links, base: document.baseURI };
			}
		});
		const found = result?.result as { image: string; links: IconLink[]; base: string } | null | undefined;
		if (!found) return { image: '', icon: shown };
		return { image: found.image ? absoluteImage(found.image, found.base) : '', icon: bestIcon(found.links, found.base) };
	} catch {
		return { image: '', icon: shown };
	}
}

const NOTHING: PageFound = { image: '', icon: '', title: '' };

/** A page's preview image, icon and title, fetched; nothing when the page can't be read. */
async function fetchPage(url: string): Promise<PageFound> {
	try {
		const res = await fetch(url, { credentials: 'omit', redirect: 'follow', signal: AbortSignal.timeout(15_000) });
		if (!res.ok || !(res.headers.get('content-type') ?? '').includes('html')) return NOTHING;
		const html = await readHead(res);
		const base = res.url || url;
		return { image: findPageImage(html, base), icon: findPageIcon(html, base), title: findPageTitle(html) };
	} catch {
		return NOTHING;
	}
}

/** The start of a response's text, enough for its head, without downloading the rest. */
async function readHead(res: Response): Promise<string> {
	if (!res.body) return (await res.text()).slice(0, HEAD_LIMIT);
	const reader = res.body.getReader();
	const decoder = new TextDecoder();
	let text = '';
	while (text.length < HEAD_LIMIT) {
		const { done, value } = await reader.read();
		if (done) break;
		text += decoder.decode(value, { stream: true });
		if (/<\/head>/i.test(text)) break;
	}
	void reader.cancel().catch(() => {});
	return text;
}

export const pageReader: PageReader = {
	allowed: () => browser.permissions.contains({ origins: ALL_SITES }),
	allow: () => browser.permissions.request({ origins: ALL_SITES }),
	async readPage(url) {
		return (await this.allowed()) ? fetchPage(url) : NOTHING;
	}
};
