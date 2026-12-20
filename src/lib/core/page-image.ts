/**
 * Reading what a bookmark shows about its page (its preview image, the og:image; its site's icon; and its title) from
 * the page's HTML.
 * Framework-free and DOM-free, so the extension's service worker can use it as well as its pages.
 */

/** Meta tags that name a preview image, best first. */
const META_NAMES = ['og:image:secure_url', 'og:image:url', 'og:image', 'twitter:image', 'twitter:image:src'];

/** Pages are read only this far: the meta tags are in the head. */
export const HEAD_LIMIT = 512 * 1024;

/** The value of `name` in one tag's attributes, entities decoded; '' when it isn't there. */
function attribute(tag: string, name: string): string {
	const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, 'i').exec(tag);
	return m ? decode(m[1] ?? m[2] ?? m[3] ?? '') : '';
}

function decode(s: string): string {
	return s
		.replace(/&#x([0-9a-f]+);/gi, (_, h: string) => String.fromCodePoint(parseInt(h, 16)))
		.replace(/&#(\d+);/g, (_, d: string) => String.fromCodePoint(Number(d)))
		.replace(/&quot;/g, '"')
		.replace(/&#39;|&apos;/g, "'")
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&amp;/g, '&');
}

/** An address as an absolute http or https URL, or '' when it isn't one. */
export function absoluteImage(value: string, pageUrl: string): string {
	try {
		const u = new URL(value.trim(), pageUrl);
		return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : '';
	} catch {
		return '';
	}
}

/** The page's preview image as an absolute address, or '' when it names none. */
export function findPageImage(html: string, pageUrl: string): string {
	const head = html.slice(0, HEAD_LIMIT);
	const found = new Map<string, string>();
	for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) {
		const key = (attribute(tag, 'property') || attribute(tag, 'name')).toLowerCase();
		const content = attribute(tag, 'content');
		if (META_NAMES.includes(key) && content && !found.has(key)) found.set(key, content);
	}
	for (const [tag] of head.matchAll(/<link\b[^>]*>/gi)) {
		if (attribute(tag, 'rel').toLowerCase() === 'image_src' && !found.has('image_src')) found.set('image_src', attribute(tag, 'href'));
	}
	for (const key of [...META_NAMES, 'image_src']) {
		const url = found.has(key) ? absoluteImage(found.get(key)!, pageUrl) : '';
		if (url) return url;
	}
	return '';
}

/** A <link> tag's attributes, as far as choosing an icon needs them. */
export interface IconLink {
	rel: string;
	href: string;
	sizes: string;
}

/** An icon link's size in pixels, for ranking: the largest of its sizes; a vector ('any', or an .svg) the largest of all. */
function iconSize(link: IconLink, touch: boolean): number {
	if (/\.svg(?:[?#]|$)/i.test(link.href)) return Infinity;
	let best = 0;
	for (const s of link.sizes.toLowerCase().split(/\s+/)) {
		if (s === 'any') return Infinity;
		const m = /^(\d+)x(\d+)$/.exec(s);
		if (m) best = Math.max(best, Number(m[1]));
	}
	// Without sizes, an apple-touch-icon is 180px by Apple's convention; a favicon may be as small as 16.
	return best || (touch ? 180 : 16);
}

/**
 * The site's icon among a page's links, as an absolute address: the largest apple-touch-icon or icon, an
 * apple-touch-icon winning a tie, else the site's /favicon.ico. '' when the page isn't on the web.
 */
export function bestIcon(links: readonly IconLink[], pageUrl: string): string {
	let best = '';
	let bestScore = -1;
	for (const link of links) {
		const rels = link.rel.toLowerCase().split(/\s+/);
		const touch = rels.includes('apple-touch-icon') || rels.includes('apple-touch-icon-precomposed');
		if (!touch && !rels.includes('icon')) continue;
		const url = absoluteImage(link.href, pageUrl);
		const score = iconSize(link, touch) + (touch ? 0.5 : 0);
		if (url && score > bestScore) {
			best = url;
			bestScore = score;
		}
	}
	return best || absoluteImage('/favicon.ico', pageUrl);
}

/** The site's icon, read from the page's head (see bestIcon). */
export function findPageIcon(html: string, pageUrl: string): string {
	const links = [...html.slice(0, HEAD_LIMIT).matchAll(/<link\b[^>]*>/gi)].map(([tag]) => ({
		rel: attribute(tag, 'rel'),
		href: attribute(tag, 'href'),
		sizes: attribute(tag, 'sizes')
	}));
	return bestIcon(links, pageUrl);
}

/** The page's title (its <title>, else og:title), whitespace collapsed, or '' when it has none. */
export function findPageTitle(html: string): string {
	const head = html.slice(0, HEAD_LIMIT);
	const title = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(head)?.[1] ?? '';
	let text = decode(title.replace(/<[^>]*>/g, ''));
	if (!text.trim()) {
		for (const [tag] of head.matchAll(/<meta\b[^>]*>/gi)) {
			if ((attribute(tag, 'property') || attribute(tag, 'name')).toLowerCase() === 'og:title') {
				text = attribute(tag, 'content');
				break;
			}
		}
	}
	return text.replace(/\s+/g, ' ').trim();
}
