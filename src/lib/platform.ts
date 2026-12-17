import { createContext } from 'svelte';
import type { Folder } from '#lib/core/folder.ts';

/** A page someone is looking at, as quick save sees it. */
export interface Page {
	url: string;
	title: string;
}

/**
 * What differs between the two builds, handed to the shared UI through Svelte context. Only the two shells
 * (src/routes for the web app, extension/ for the browser extension) make one.
 */
export interface Platform {
	/** Which build is running. Views use it only for wording; behaviour goes through the members below. */
	readonly kind: 'extension' | 'web';
	/** The folder this build keeps its bookmarks in. */
	folder(): Promise<Folder>;
	/**
	 * Where the app sits beside the page being read (the extension's side panel): the page in view, and a way to
	 * hear when it changes. Absent where there is no such page.
	 */
	readonly beside?: {
		currentPage(): Promise<Page | null>;
		/** Calls `onChange` when another page comes into view or the one in view changes; returns a function that stops. */
		watch(onChange: () => void): () => void;
	};
	/** Opens the full manager in a tab; absent where the app already is the full manager. */
	openManager?(): void;
}

export const [getPlatform, setPlatform] = createContext<Platform>();
