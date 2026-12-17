import type { Folder } from '#lib/core/folder.ts';
import { handleFolder, type FolderWording } from '#lib/core/folder-fsa.ts';

/** The folder in the browser's private storage (the Origin Private File System) that holds the bookmarks. */
const NAME = 'bookmarks';

export const BROWSER_WORDING: FolderWording = {
	gone: "The bookmarks stored in this browser can't be read. If this site's data was cleared, they were deleted with it.",
	denied: "This browser no longer lets the page use the bookmarks stored in it. Reload the page."
};

/** The bookmarks folder in browser storage, made if it isn't there yet. */
export async function browserFolder(): Promise<Folder> {
	const root = await navigator.storage.getDirectory();
	return handleFolder(await root.getDirectoryHandle(NAME, { create: true }), BROWSER_WORDING);
}
