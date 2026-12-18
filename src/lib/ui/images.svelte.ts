import { bookmarkInTrash, setImages, type Library } from '#lib/core/library.ts';
import type { BookmarkRecord } from '#lib/core/types.ts';
import type { LibraryState } from '#lib/ui/library.svelte.ts';
import type { PageImages } from '#lib/platform.ts';

/** When each bookmark's page was last read for an image, kept per device so a page without one isn't read again soon. */
const TRIED_KEY = 'image-tried';
/** How long before a page that had no image is read again. */
const RETRY_DAYS = 30;
/** Pages read at the same time. */
const AT_ONCE = 3;
/** Pages read before what was found is saved, as one change. */
const PER_SAVE = 12;

export type Tried = Record<string, string>;

/**
 * The bookmarks to look for images for, newest first: web pages with no image, not in Trash, whose page wasn't read
 * in the last RETRY_DAYS.
 */
export function wantingImages(lib: Library, tried: Tried, now: string): BookmarkRecord[] {
	const since = new Date(Date.parse(now) - RETRY_DAYS * 86_400_000).toISOString();
	return [...lib.bookmarks.values()]
		.filter((b) => !b.deleted && !b.image && /^https?:/i.test(b.url) && !bookmarkInTrash(lib, b) && !((tried[b.id] ?? '') > since))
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
 * Finds preview images for bookmarks that have none, a few pages at a time, while the build may read other sites.
 * `run` is safe to call whenever the library changes: one pass runs at a time across the extension's pages (a Web
 * Lock), and a call during a pass makes it look again afterwards.
 */
export class ImageFinder {
	#images: PageImages;
	#lib: LibraryState;
	#running = false;
	#again = false;

	constructor(images: PageImages, lib: LibraryState) {
		this.#images = images;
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
				if (!(await this.#images.allowed())) return;
				await navigator.locks.request('find-images', { ifAvailable: true }, (lock) => (lock ? this.#pass() : undefined));
			} while (this.#again);
		} catch (e) {
			console.error('Finding page images stopped.', e);
		} finally {
			this.#running = false;
		}
	}

	async #pass(): Promise<void> {
		const tried = readTried();
		const todo = wantingImages(this.#lib.library, tried, new Date().toISOString());
		for (let start = 0; start < todo.length; start += PER_SAVE) {
			const found = new Map<string, string>();
			const group = todo.slice(start, start + PER_SAVE);
			for (let i = 0; i < group.length; i += AT_ONCE) {
				await Promise.all(
					group.slice(i, i + AT_ONCE).map(async (b) => {
						const image = await this.#images.ofPage(b.url);
						tried[b.id] = new Date().toISOString();
						if (image) found.set(b.id, image);
					})
				);
			}
			localStorage.setItem(TRIED_KEY, JSON.stringify(tried));
			if (found.size) await this.#lib.apply((l, now) => setImages(l, found, now));
		}
	}
}
