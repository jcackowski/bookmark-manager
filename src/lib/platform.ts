import { createContext } from 'svelte';
import type { Folder } from '#lib/core/folder.ts';
import type { SharedPage } from '#lib/core/shared-page.ts';
import type { RemoteStore } from '#lib/core/sync.ts';
import type { BackupState } from '#lib/ui/backup.svelte.ts';
import type { LibraryState } from '#lib/ui/library.svelte.ts';
import type { SyncState } from '#lib/ui/sync.svelte.ts';

/** A page someone is looking at, as quick save sees it. */
export interface Page {
	url: string;
	title: string;
	/** Its preview image, when it could be read; '' or absent otherwise. */
	image?: string;
	/** Its site's icon, when known; '' or absent otherwise. */
	icon?: string;
}

/**
 * What the browser's own controls (the extension's right-click menu and shortcuts) ask the side panel to show: the page
 * in view, to choose a folder for (`choose`, and `pictures` when its preview image and icon took longer to read); a
 * link's save, by the bookmark it made or the one that already had that address, or that it failed; or the Library tab.
 */
export type PanelRequest = { kind: 'choose'; page: Page } | { kind: 'pictures'; page: Page } | { kind: 'saved' | 'exists'; id: string } | { kind: 'failed' } | { kind: 'library' };

/** What reading a page found: its preview image, its site's icon and its title, each '' when there's none. */
export interface PageFound {
	image: string;
	icon: string;
	title: string;
}

/**
 * Reading bookmarks' pages for their preview images and titles (the extension). It needs leave to read pages on
 * every site, which is optional and asked for once.
 */
export interface PageReader {
	/** Whether that leave is given. */
	allowed(): Promise<boolean>;
	/** Asks for it. Browsers allow asking only straight from a click, so call it first thing in one. */
	allow(): Promise<boolean>;
	/** What the page shows; all '' when it can't be read. */
	readPage(url: string): Promise<PageFound>;
}

/** Where the full manager can be opened: Settings, its Backups, or a folder by its id. */
export type ManagerPlace = 'settings' | 'backups' | { folder: string };

/** Where a sync service keeps things, worded to follow "in". */
export interface SyncPlaces {
	/** The person's space there ("your Google Drive"). */
	readonly home: string;
	/** The folder holding the bookmarks file. */
	readonly file: string;
	/** The folder holding the daily backups. */
	readonly backups: string;
}

/** What someone enters to connect a service that has no sign-in window of its own. */
export interface ServerLogin {
	/** The folder's or repository's address, as typed. */
	address: string;
	/** '' where the service asks for none. */
	user: string;
	/** The password, or the token that stands for one. */
	password: string;
}

/** The wording of the form that asks for a `ServerLogin`. */
export interface ServerWords {
	/** What the address is of, as its label, and what to enter. */
	readonly address: string;
	readonly addressHint: string;
	/** What to do to use another address, while signing in again to this one. */
	readonly addressKept: string;
	/** Whether it asks for a username. */
	readonly user: boolean;
	/** The password's or token's label, and what to know about it. */
	readonly secret: string;
	readonly secretHint: string;
	/** Where to get a token, when that's one known page. */
	readonly secretLink?: { readonly text: string; readonly url: string };
	/** Said when the saved sign-in stops working. */
	readonly expired: string;
}

/** A sync destination this build offers, and the sign-in it needs. */
export interface SyncConnector {
	/** The service's name, for wording ("Google Drive"). */
	readonly service: string;
	/** Which service it is: the device's stored choice, and its logo. Never changed once released. */
	readonly id: string;
	readonly places: SyncPlaces;
	/** Set for a service without a sign-in window of its own: connecting takes a `ServerLogin`, asked for in a form. */
	readonly server?: {
		readonly words: ServerWords;
		/** What to know before connecting from this build. */
		readonly note?: string;
		/** The address and username connected, to sign in again with. */
		readonly known: { readonly address: string; readonly user: string } | null;
	};
	/** Whether a sign-in is stored. */
	connected(): Promise<boolean>;
	/**
	 * Signs in: with `login` for a service with `server`, else in the service's own sign-in window. Where sign-in leaves
	 * the page, this never returns. Called straight from a click, so it can ask the browser for access first.
	 */
	connect(login?: ServerLogin): Promise<void>;
	/** Finishes a sign-in that came back to the page by redirect, if there is one; says whether there was. */
	resume?(): Promise<boolean>;
	/** Forgets the sign-in. The cloud file stays where it is. */
	disconnect(): Promise<void>;
	/** The cloud file to sync with. */
	remote(): RemoteStore;
	/** Gets a fresh access token after the service turned the current one down. */
	renew(): Promise<void>;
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
	 * Adds a history entry at the same address, so Back closes the layer that just opened (`BackStack`) rather than
	 * leaving the app. The web app's goes through SvelteKit's router, which owns the history there.
	 */
	pushHistory(): void;
	/**
	 * Where the app sits beside the page being read (the extension's side panel): the page in view, and a way to
	 * hear when it changes. Absent where there is no such page.
	 */
	readonly beside?: {
		currentPage(): Promise<Page | null>;
		/** Calls `onChange` when another page comes into view or the one in view changes; returns a function that stops. */
		watch(onChange: () => void): () => void;
		/**
		 * Calls `onRequest` for each request made from the browser's controls in this window, including one made just
		 * before the panel opened; returns a function that stops.
		 */
		watchRequests?(onRequest: (request: PanelRequest) => void): () => void;
	};
	/**
	 * Opens the full manager in a tab, on Settings or a folder when asked; absent where the app already is the full
	 * manager.
	 */
	openManager?(at?: ManagerPlace): void;
	/** Reading bookmarks' pages; absent where this build can't read other sites' pages (the web app). */
	readonly pages?: PageReader;
	/** The sync destinations to choose from, one connected at a time; empty where this build has none set up. */
	readonly sync: readonly SyncConnector[];
	/** Newer versions of the app; absent where the browser updates it by itself (the extension). */
	readonly update?: {
		/** Whether a newer version is out than the one running; reactive. */
		readonly ready: boolean;
		/** Reloads the page to get it. */
		reload(): void;
	};
	/**
	 * A page shared to the app as it opened (the web app's /add), taken once: undefined when nothing was shared,
	 * null when what was shared held no web address. Absent where pages can't be shared to the app.
	 */
	takeShared?(): Promise<SharedPage | null | undefined>;
	/**
	 * Test builds only: called once the bookmarks are open, with the app's state, to put the test hook on the page
	 * (`src/lib/ui/test-hook.ts`). Absent in every build that ships.
	 */
	testHook?(app: AppState): void;
}

/** The app's shared state, as `ManagerShell` makes it. */
export interface AppState {
	lib: LibraryState;
	sync: SyncState | null;
	backups: BackupState;
}

export const [getPlatform, setPlatform] = createContext<Platform>();
