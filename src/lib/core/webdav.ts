import type { Fetch } from '#lib/core/drive.ts';
import { RemoteError } from '#lib/core/remote-error.ts';

/**
 * The few WebDAV calls the app makes (RFC 4918), against one folder on a server the person uses. Every call carries
 * the username and password, so only https addresses are taken.
 */

/** Where the folder is and how to sign in to it. `url` ends with a slash. */
export interface WebDavAccount {
	url: string;
	user: string;
	password: string;
}

/** What the server says of one file or folder. */
export interface DavEntry {
	/** The last part of its address, decoded. */
	name: string;
	/** The server's mark of its contents; null where it gives none. */
	etag: string | null;
	/** ISO time; null where the server gives none. */
	modified: string | null;
	folder: boolean;
}

/** What to do about a file that's there already: overwrite it, only while it's still at this ETag, or not at all. */
export type PutWhen = { etag: string } | 'absent' | 'always';

export interface Dav {
	/** What's at `path`, or null when nothing is. */
	find(path: string): Promise<DavEntry | null>;
	/** What's in the folder `path`, itself included; null when it isn't there. */
	list(path: string): Promise<DavEntry[] | null>;
	/** A file's text, or null when it isn't there. */
	get(path: string): Promise<string | null>;
	/** Saves a file. False when the server refused because of `when`. */
	put(path: string, text: string, when: PutWhen): Promise<boolean>;
	/** Makes a folder, unless it's there. */
	makeFolder(path: string): Promise<void>;
	/** Deletes a file; one already gone is fine. */
	remove(path: string): Promise<void>;
}

/** The folder address someone typed, as the one to use. Throws, saying what's wrong, when it can't be one. */
export function folderAddress(typed: string): string {
	const text = typed.trim();
	if (!text) throw new Error('Enter the address of the folder.');
	let url: URL;
	try {
		url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`);
	} catch {
		throw new Error("That isn't a web address. It should look like https://cloud.example.com/bookmarks/.");
	}
	if (url.protocol !== 'https:') throw new Error('The address has to start with https://, since your password is sent with every request.');
	if (url.username || url.password) throw new Error('Leave the username and password out of the address, and enter them below.');
	url.search = '';
	url.hash = '';
	if (!url.pathname.endsWith('/')) url.pathname += '/';
	return url.href;
}

const basic = (user: string, password: string) => `Basic ${btoa(String.fromCharCode(...new TextEncoder().encode(`${user}:${password}`)))}`;

const PROPS = '<?xml version="1.0" encoding="utf-8"?><propfind xmlns="DAV:"><prop><getetag/><getlastmodified/><resourcetype/></prop></propfind>';

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const unescapeXml = (s: string) =>
	s.replace(/&(?:#x([\da-f]+)|#(\d+)|(\w+));/gi, (all, hex?: string, dec?: string, name?: string) => (hex ? String.fromCodePoint(parseInt(hex, 16)) : dec ? String.fromCodePoint(Number(dec)) : (ENTITIES[name!] ?? all)));

/** The contents of each `<name>` element, whatever namespace prefix the server puts on it. */
function elements(xml: string, name: string): string[] {
	return [...xml.matchAll(new RegExp(`<(?:[\\w.-]+:)?${name}(?:\\s[^>]*)?(?:/>|>([\\s\\S]*?)</(?:[\\w.-]+:)?${name}\\s*>)`, 'g'))].map((m) => m[1] ?? '');
}
const text = (xml: string, name: string) => unescapeXml((elements(xml, name)[0] ?? '').replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')).trim();

function decoded(part: string): string {
	try {
		return decodeURIComponent(part);
	} catch {
		return part;
	}
}

/** The files and folders in a PROPFIND answer. */
export function davEntries(xml: string): DavEntry[] {
	return elements(xml, 'response').map((r) => {
		const time = Date.parse(text(r, 'getlastmodified'));
		return {
			name: decoded(text(r, 'href').replace(/\/+$/, '').split('/').pop() ?? ''),
			etag: text(r, 'getetag') || null,
			modified: Number.isNaN(time) ? null : new Date(time).toISOString(),
			folder: elements(elements(r, 'resourcetype')[0] ?? '', 'collection').length > 0
		};
	});
}

/** An error status, in words that say what to do. */
function refused(status: number): RemoteError {
	const said: Record<number, string> = {
		401: "The server didn't accept the username or password.",
		403: "The server didn't allow that. Check that you can change files in this folder.",
		404: "The folder isn't on the server any more.",
		409: "The folder isn't on the server any more.",
		423: 'The file is locked on the server. Try again in a moment.',
		429: 'The server is turning requests away for now. Try again in a few minutes.',
		507: 'There is no space left on the server.'
	};
	return new RemoteError(status, said[status] ?? `The server answered with an error (${status}).`);
}

export interface DavOptions {
	/** What to say when the server can't be reached; the browser doesn't tell the app why. */
	unreachable: string;
	/** How long to wait for an answer. */
	timeout?: number;
	/** Waits before asking again about a locked file. */
	wait?: (ms: number) => Promise<void>;
}

/**
 * How long to wait each time a file is locked: servers such as Nextcloud lock one while another device saves it, which
 * takes a moment.
 */
const LOCKED_MS = [500, 1000, 2000, 4000];

/** The WebDAV calls, with the sign-in `account` gives; paths are under its folder. */
export function webdav(fetcher: Fetch, account: () => Promise<WebDavAccount>, { unreachable, timeout = 60_000, wait = (ms) => new Promise((done) => setTimeout(done, ms)) }: DavOptions): Dav {
	async function once(method: string, path: string, headers: Record<string, string> = {}, body?: string): Promise<{ status: number; text: string }> {
		const { url, user, password } = await account();
		try {
			const res = await fetcher(url + path, {
				method,
				headers: { Authorization: basic(user, password), ...headers },
				body,
				// The sign-in is in the header: no cookies, and no password window of the browser's own.
				credentials: 'omit',
				cache: 'no-store',
				signal: AbortSignal.timeout(timeout)
			});
			return { status: res.status, text: await res.text() };
		} catch {
			throw new Error(unreachable);
		}
	}
	async function call(...request: Parameters<typeof once>): ReturnType<typeof once> {
		for (const ms of LOCKED_MS) {
			const answer = await once(...request);
			if (answer.status !== 423) return answer;
			await wait(ms);
		}
		return once(...request);
	}
	const ok = (status: number) => status >= 200 && status < 300;

	async function propfind(path: string, depth: '0' | '1'): Promise<DavEntry[] | null> {
		const { status, text } = await call('PROPFIND', path, { Depth: depth, 'Content-Type': 'application/xml; charset=utf-8' }, PROPS);
		if (status === 404) return null;
		if (status !== 207) throw ok(status) || status === 405 || status === 501 ? new RemoteError(status, "That address answered, but it isn't a WebDAV folder.") : refused(status);
		return davEntries(text);
	}

	return {
		find: async (path) => (await propfind(path, '0'))?.[0] ?? null,
		list: (path) => propfind(path, '1'),
		async get(path) {
			const { status, text } = await call('GET', path);
			if (status === 404) return null;
			if (!ok(status)) throw refused(status);
			return text;
		},
		async put(path, text, when) {
			const only: Record<string, string> = when === 'always' ? {} : when === 'absent' ? { 'If-None-Match': '*' } : { 'If-Match': when.etag };
			const { status } = await call('PUT', path, { 'Content-Type': path.endsWith('.json') ? 'application/json' : 'text/plain', ...only }, text);
			if (status === 412) return false;
			if (!ok(status)) throw refused(status);
			return true;
		},
		async makeFolder(path) {
			if (await this.find(path)) return;
			const { status } = await call('MKCOL', path);
			// 405: another device made it just now.
			if (!ok(status) && status !== 405) throw refused(status);
		},
		async remove(path) {
			const { status } = await call('DELETE', path);
			if (!ok(status) && status !== 404) throw refused(status);
		}
	};
}
