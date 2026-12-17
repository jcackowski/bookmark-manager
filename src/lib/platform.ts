import { createContext } from 'svelte';
import type { Folder } from '#lib/core/folder.ts';

/**
 * What differs between the two builds, handed to the shared UI through Svelte context. Only the two shells
 * (src/routes for the web app, extension/ for the browser extension) make one.
 */
export interface Platform {
	/** Which build is running. Views use it only for wording; behaviour goes through the methods below. */
	readonly kind: 'extension' | 'web';
	/** The folder this build keeps its bookmarks in. */
	folder(): Promise<Folder>;
}

export const [getPlatform, setPlatform] = createContext<Platform>();
