import { browser } from 'wxt/browser';
import { absoluteImage, findPageImage, findPageTitle, HEAD_LIMIT } from '#lib/core/page-image.ts';
import type { PageFound, PageReader } from '#lib/platform.ts';

/*
 * Reading pages' preview images (and, for pages fetched, their titles). An open tab is read in place (`scripting`), which needs access to its site: the
 * `activeTab` grant that the right-click menu and the shortcut give, or the optional leave to read every site, which
 * the side panel and finding images for older bookmarks need. Without access these give '' and the bookmark shows a
 * letter tile.
 */

/** The optional host permissions (see `optional_host_permissions` in wxt.config.ts). */
export const ALL_SITES = ['https://*/*', 'http://*/*'];

/** The open tab's preview image, read from its document, or '' (no access, or none). */
export async function tabImage(tabId: number | undefined): Promise<string> {
	if (tabId === undefined) return '';
	try {
		const [result] = await browser.scripting.executeScript({
			target: { tabId },
			// Runs in the page: the same tags as findPageImage, read from the live document.
			func: () => {
				const names = ['og:image:secure_url', 'og:image:url', 'og:image', 'twitter:image', 'twitter:image:src'];
				for (const n of names) {
					const v = document.querySelector(`meta[property="${n}" i], meta[name="${n}" i]`)?.getAttribute('content');
					if (v) return { value: v, base: document.baseURI };
				}
				const link = document.querySelector('link[rel="image_src" i]')?.getAttribute('href');
				return link ? { value: link, base: document.baseURI } : null;
			}
		});
		const found = result?.result as { value: string; base: string } | null | undefined;
		return found ? absoluteImage(found.value, found.base) : '';
	} catch {
		return '';
	}
}

const NOTHING: PageFound = { image: '', title: '' };

/** A page's preview image and title, fetched; nothing when the page can't be read. */
async function fetchPage(url: string): Promise<PageFound> {
	try {
		const res = await fetch(url, { credentials: 'omit', redirect: 'follow', signal: AbortSignal.timeout(15_000) });
		if (!res.ok || !(res.headers.get('content-type') ?? '').includes('html')) return NOTHING;
		const html = await readHead(res);
		return { image: findPageImage(html, res.url || url), title: findPageTitle(html) };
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
