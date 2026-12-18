/**
 * A page shared to the app (Android's share sheet through the share target or a relay app, an iOS Shortcut, or a
 * link to /add), read from the `url`, `text` and `title` it arrives with. Android leaves `url` empty and puts the
 * link in `text`, often after the page's title ("Some page https://…"), so each is searched in turn.
 */

export interface SharedPage {
	url: string;
	title: string;
}

/** A web address in running text, up to the first space; punctuation that usually ends a sentence is left off. */
const WEB_ADDRESS = /https?:\/\/[^\s<>"]+/i;

function findAddress(value: string): string | null {
	const found = WEB_ADDRESS.exec(value)?.[0];
	return found ? found.replace(/[.,;:!?)\]}'"]+$/, '') : null;
}

/** The page in what was shared, or null when none of it holds a web address. */
export function sharedPage(fields: { url?: string | null; text?: string | null; title?: string | null }): SharedPage | null {
	const url = (fields.url ?? '').trim();
	const text = (fields.text ?? '').trim();
	const title = (fields.title ?? '').trim();
	const address = findAddress(url) ?? findAddress(text) ?? findAddress(title);
	if (!address) return null;
	// The title as sent, else what's left of the text around the address; never the address itself.
	const leftover = text.replace(address, '').replace(/\s+/g, ' ').trim().replace(/[\s:.,;–—-]+$/, '');
	const named = [title, leftover].find((t) => t && !findAddress(t)) ?? '';
	return { url: address, title: named };
}
