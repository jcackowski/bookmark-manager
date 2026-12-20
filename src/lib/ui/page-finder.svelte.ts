import { bookmarkInTrash, fillFromPages, type Library } from '#lib/core/library.ts';
import type { BookmarkRecord } from '#lib/core/types.ts';
import type { LibraryState } from '#lib/ui/library.svelte.ts';
import type { PageFound, PageReader } from '#lib/platform.ts';

/** When each bookmark's page was last read, kept per device so a page with nothing to add isn't read again soon. */
const TRIED_KEY = 'image-tried';
/** How long before a page is read again. */
const RETRY_DAYS = 30;
/** Pages read at the same time. */
const AT_ONCE = 3;
/** Pages read before what was found is saved, as one change. */
const PER_SAVE = 12;

export type Tried = Record<string, string>;

/**
 * The bookmarks whose pages are worth reading, newest first: web pages missing a picture (both an image and an icon)
 * or a page title, not in Trash, whose page wasn't read in the last RETRY_DAYS.
 */
export function wantingPages(lib: Library, tried: Tried, now: string): BookmarkRecord[] {
	const since = new Date(Date.parse(now) - RETRY_DAYS * 86_400_000).toISOString();
	return [...lib.bookmarks.values()]
		.filter(
			(b) => !b.deleted && ((!b.image && !b.icon) || !b.pageTitle) && /^https?:/i.test(b.url) && !bookmarkInTrash(lib, b) && !((tried[b.id] ?? '') > since)
		)
		.sort((a, b) => b.created.localeCompare(a.created));
}

function readTried(): Tried {
	try {
		const v: unknown = JSON.parse(localStorage.getItem(TRIED_KEY) ?? '{}');
		return v && typeof v === 'object' ? (v as Tried) : {};
	} catch {
		return {};
	}
}

/**
 * Reads bookmarks' pages for the images and titles they're missing, a few pages at a time, while the build may read
 * other sites. `run` is safe to call whenever the library changes: one pass runs at a time across the extension's
 * pages (a Web Lock), and a call during a pass makes it start over after its current group, newest first, so a
 * bookmark just saved doesn't wait behind older ones.
 */
export class PageFinder {
	#pages: PageReader;
	#lib: LibraryState;
	#running = false;
	#again = false;

	constructor(pages: PageReader, lib: LibraryState) {
		this.#pages = pages;
		this.#lib = lib;
	}

	async run(): Promise<void> {
		if (this.#running) {
			this.#again = true;
			return;
		}
		this.#running = true;
		try {
			do {
				this.#again = false;
				if (!(await this.#pages.allowed())) return;
				await navigator.locks.request('read-pages', { ifAvailable: true }, (lock) => (lock ? this.#pass() : undefined));
			} while (this.#again);
		} catch (e) {
			console.error('Reading pages for images and titles stopped.', e);
		} finally {
			this.#running = false;
		}
	}

	async #pass(): Promise<void> {
		const tried = readTried();
		const todo = wantingPages(this.#lib.library, tried, new Date().toISOString());
		for (let start = 0; start < todo.length && !this.#again; start += PER_SAVE) {
			const found = new Map<string, PageFound>();
			const group = todo.slice(start, start + PER_SAVE);
			for (let i = 0; i < group.length; i += AT_ONCE) {
				await Promise.all(
					group.slice(i, i + AT_ONCE).map(async (b) => {
						const page = await this.#pages.readPage(b.url);
						tried[b.id] = new Date().toISOString();
						if (page.image || page.icon || page.title) found.set(b.id, page);
					})
				);
			}
			localStorage.setItem(TRIED_KEY, JSON.stringify(tried));
			if (found.size) await this.#lib.apply((l, now) => fillFromPages(l, found, now));
		}
	}
}
