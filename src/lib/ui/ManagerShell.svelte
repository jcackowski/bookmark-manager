<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import ArrowUpDown from '@lucide/svelte/icons/arrow-up-down';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import MenuIcon from '@lucide/svelte/icons/menu';
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import SlidersHorizontal from '@lucide/svelte/icons/sliders-horizontal';
	import Search from '@lucide/svelte/icons/search';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import BookmarkIcon from '@lucide/svelte/icons/bookmark';
	import Inbox from '@lucide/svelte/icons/inbox';
	import SettingsIcon from '@lucide/svelte/icons/settings';
	import LibraryIcon from '@lucide/svelte/icons/library';
	import ImageIcon from '@lucide/svelte/icons/image';
	import TagIcon from '@lucide/svelte/icons/tag';
	import '#lib/styles/font.css';
	import '#lib/styles/tokens.css';
	import '#lib/styles/global.css';
	import { onMount, tick } from 'svelte';
	import { SvelteMap, SvelteSet } from 'svelte/reactivity';
	import {
		bookmarkInTrash,
		bookmarksIn,
		childFolders,
		treeFolders,
		deleteFromTrash,
		descendants,
		emptyTrash,
		folderGroups,
		homeOf,
		folderOptions,
		folderPath,
		liveFolder,
		moveBack,
		moveBookmarks,
		NO_CHANGE,
		parentFolder,
		placeBookmarks,
		placeFolders,
		restoreBookmark,
		restoreBookmarks,
		restoreFolder,
		restoreFolders,
		setSort,
		setTopFolderSort,
		topFolderSort,
		topToManual,
		andThen,
		topmostFolders,
		allBookmarks,
		bookmarksTagged,
		deleteTag,
		deleteTags,
		draftBookmark,
		liveTag,
		liveTags,
		tagsMatching,
		unusedTags,
		savePage,
		trashBookmark,
		trashContents,
		trashBookmarks,
		trashFolder,
		trashFolders,
		type Change,
		type Library
	} from '#lib/core/library.ts';
	import { search } from '#lib/core/search.ts';
	import { shownTitle, UNSORTED_ID, type BookmarkRecord, type FolderSort, type Sort, type TagRecord } from '#lib/core/types.ts';
	import { getPlatform, type PanelRequest } from '#lib/platform.ts';
	import {
		batchActions,
		bookmarkActions,
		displayItems,
		folderActions,
		folderSortItems,
		SORT_LABELS,
		sortItems,
		tagActions,
		tagSortItems,
		trashActions,
		trashPlaceActions,
		widthActions,
		type BatchHandlers,
		type BookmarkHandlers,
		type FolderHandlers,
		type Place,
		type TagHandlers
	} from '#lib/ui/actions.ts';
	import { browserBackupFolders } from '#lib/ui/backup-folder.ts';
	import { BackupState } from '#lib/ui/backup.svelte.ts';
	import BookmarkList from '#lib/ui/BookmarkList/index.ts';
	import { DeviceSortState, LIST_SORTS, TAG_SORT_LABELS, TagSortState } from '#lib/ui/device-sort.svelte.ts';
	import { DisplayState, type Display } from '#lib/ui/display.svelte.ts';
	import { BackStack, setBackStack } from '#lib/ui/back-stack.ts';
	import ConfirmDialog from '#lib/ui/ConfirmDialog.svelte';
	import { DragState, dropZone, type DragPayload, type DropHit, type DropTarget } from '#lib/ui/drag.svelte.ts';
	import DragLayer from '#lib/ui/DragLayer.svelte';
	import EditPanel from '#lib/ui/EditPanel/index.ts';
	import FolderDialog from '#lib/ui/FolderDialog.svelte';
	import FolderGroups from '#lib/ui/FolderGroups.svelte';
	import FolderIconDialog from '#lib/ui/FolderIconDialog/index.ts';
	import FolderMark from '#lib/ui/FolderMark.svelte';
	import FolderTree from '#lib/ui/FolderTree.svelte';
	import { LibraryState, setLibrary } from '#lib/ui/library.svelte.ts';
	import Menu from '#lib/ui/Menu.svelte';
	import { setFrame } from '#lib/ui/frame.ts';
	import { MenuState, setMenu } from '#lib/ui/menu.svelte.ts';
	import MergeTagDialog from '#lib/ui/MergeTagDialog.svelte';
	import MoveDialog from '#lib/ui/MoveDialog.svelte';
	import type { Anchor } from '#lib/ui/place.ts';
	import QuickSave from '#lib/ui/QuickSave.svelte';
	import SelectionBar from '#lib/ui/SelectionBar.svelte';
	import { SelectionState, type SelectionKind } from '#lib/ui/selection.svelte.ts';
	import ResizeHandle from '#lib/ui/ResizeHandle.svelte';
	import { EDIT_PANE, editMax, fitWidth, PaneWidthState, SIDEBAR, sidebarMax } from '#lib/ui/pane-width.svelte.ts';
	import { SyncState, setSync } from '#lib/ui/sync.svelte.ts';
	import Toast from '#lib/ui/Toast.svelte';
	import TrashList from '#lib/ui/TrashList.svelte';
	import { PageFinder } from '#lib/ui/page-finder.svelte.ts';
	import { setToast, ToastState } from '#lib/ui/toast.svelte.ts';
	import PlaceEntry from '#lib/ui/PlaceEntry.svelte';
	import SettingsView from '#lib/ui/Settings/index.ts';
	import SlideLayer from '#lib/ui/SlideLayer.svelte';
	import { swipe } from '#lib/ui/swipe.ts';
	import SyncDot from '#lib/ui/SyncDot.svelte';
	import TagDialog from '#lib/ui/TagDialog.svelte';
	import TagsPage from '#lib/ui/TagsPage.svelte';
	import Tip from '#lib/ui/Tip.svelte';

	/**
	 * The app: folders, the bookmarks in the chosen folder (or matching a search), and the edit panel. Wide windows
	 * show all three side by side, medium ones two (the edit panel takes the list's place unless the folders are
	 * hidden), and narrow ones (phones) one at a time, with the folders in a drawer and the edit panel
	 * sliding over the list; there, Back closes the drawer, the edit panel or a dialog over it, and a swipe right on the
	 * list opens the drawer. The folder
	 * sidebar and, with three panes, the edit pane can be resized; their widths stay on the device. Beside a page (the
	 * side panel) two tabs split saving from browsing: Save, for the page in view, and Library, for finding one: a
	 * search over All bookmarks or Unsorted in a plain list, always one pane. Folders, tags, Trash and choosing several
	 * are in the manager. The edit pane's place is the right-hand frame: Move to… and Merge into… take it too, over the
	 * edit pane if one is open, and opening something else lets go of them.
	 */
	const platform = getPlatform();
	/** Whether this is the side panel, whose Library is only for finding a page. */
	const inSidePanel = !!platform.beside;
	const lib = setLibrary(new LibraryState(platform));
	const sync = setSync(platform.sync.length ? new SyncState(lib, platform.sync) : null);
	const backups = new BackupState(lib, browserBackupFolders());
	const menu = setMenu(new MenuState());
	const toasts = setToast(new ToastState());
	const back = setBackStack(new BackStack({ push: () => platform.pushHistory(), back: (steps) => history.go(-steps) }));
	const finder = platform.pages ? new PageFinder(platform.pages, lib) : null;
	/** Whether this build may read other sites' pages for preview images; null until known, or where it can't. */
	let imagesAllowed = $state<boolean | null>(null);
	/** Set once the offer to show page images is turned down on this device; Settings still has the button. */
	const IMAGES_OFFER_KEY = 'images-offer-dismissed';
	let imagesOfferDismissed = $state(localStorage.getItem(IMAGES_OFFER_KEY) === '1');
	/** The manager tab asks once for leave to read pages, until it's given or turned down. */
	const imagesOffer = $derived(imagesAllowed === false && !platform.beside && !imagesOfferDismissed);
	const sidebar = new PaneWidthState('sidebar-width', SIDEBAR);
	const editPane = new PaneWidthState('edit-pane-width', EDIT_PANE);
	const selection = new SelectionState();

	type Pane = 'list' | 'edit';
	type DialogState =
		| { kind: 'new-folder'; parentId: string | null }
		| { kind: 'rename-folder'; id: string }
		| { kind: 'folder-icon'; id: string }
		| { kind: 'move'; what: SelectionKind; ids: string[]; chosen: string; batch: boolean; keyboard: boolean }
		| { kind: 'new-tag' }
		| { kind: 'merge-tag'; id: string; name: string; next: string | null }
		| { kind: 'rename-tag'; id: string; name: string; next: string | null }
		| { kind: 'delete-tag'; id: string; name: string; count: number; next: string | null }
		| { kind: 'delete-unused'; count: number }
		| { kind: 'delete'; title: string; message: string; label: string; change: (l: Library, now: string) => Change; index: number }
		| null;

	let width = $state(0);
	let chosenFolder = $state(UNSORTED_ID);
	let chosenTag = $state('');
	/**
	 * What the main pane shows: All bookmarks, the chosen folder, the Tags page, the chosen tag, Trash or Settings. A
	 * search shows its results over any of them but the Tags page, where the box finds tags. It opens on All bookmarks.
	 */
	let view = $state<'all' | 'folder' | 'tags' | 'tag' | 'trash' | 'settings'>('all');
	/** The side panel's tab: Save, for the page in view, or Library, for browsing. It opens on Save. */
	let tab = $state<'save' | 'library'>('save');
	let quickSave: QuickSave | undefined = $state();
	/** How All bookmarks, a tag's bookmarks and Trash are sorted on this device. */
	const allSort = new DeviceSortState('all-bookmarks-sort');
	const tagSort = new DeviceSortState('tag-sort');
	const trashSort = new DeviceSortState('trash-sort');
	/** How the Tags page lists tags on this device. */
	const tagListSort = new TagSortState('tag-list-sort');
	/** How bookmarks are listed on this device, in every list of them. */
	const display = new DisplayState('bookmark-display');
	/** The side panel's list, whatever the manager's Display is set to: its rows say most about each bookmark. */
	const PANEL_DISPLAY: Display = { layout: 'list', notes: false, tags: true, columns: 1 };
	/** The shapes of the preview images loaded this visit, by address, as BookmarkList learns them. */
	const imageShapes = new SvelteMap<string, number>();
	let editing = $state<string | null>(null);
	/** While a new bookmark is being filled in, in the edit pane: the folder it starts in. */
	let adding = $state<string | null>(null);
	let query = $state('');
	let pane = $state<Pane>('list');
	let editPanel: EditPanel | undefined = $state();
	let drawerOpen = $state(false);
	let drawerEl: HTMLDivElement | undefined = $state();
	let tabsEl: HTMLDivElement | undefined = $state();
	/** Where the edit layer starts in a narrow window: under the side panel's tab bar, where it shows. */
	let editTop = $state(0);
	/** How far open a finger has pulled the drawer, 0 to 1; null when no finger is moving it. */
	let drawerPull = $state<number | null>(null);
	let dialog = $state<DialogState>(null);
	let searchInput: HTMLInputElement | undefined = $state();
	let searchFocused = $state(false);
	/** The main pane's sticky toolbar's height: rows reached by keyboard scroll into view below it. */
	let toolbarHeight = $state(0);
	/** Said to screen readers after a move without dragging: where the item went. */
	let announcement = $state('');
	/** The folders open in the tree. */
	const expanded = new SvelteSet<string>();

	const columns = $derived(inSidePanel ? 1 : width >= 1000 ? 3 : width >= 680 ? 2 : 1);
	/** The chosen folder, or Unsorted once it is deleted (here or in another page). */
	const folderId = $derived(liveFolder(lib.library, chosenFolder) ? chosenFolder : UNSORTED_ID);
	/** Searching bookmarks: on the Tags page the box finds tags instead. */
	const searching = $derived(query.trim() !== '' && view !== 'tags');
	/** The view in effect: a folder or tag that's gone (deleted here or on another device) leaves All bookmarks showing. */
	const shown = $derived((view === 'folder' && !liveFolder(lib.library, chosenFolder)) || (view === 'tag' && !liveTag(lib.library, chosenTag)) ? 'all' : view);
	const inAll = $derived(shown === 'all' && !searching);
	const inFolder = $derived(shown === 'folder' && !searching);
	const inTag = $derived(shown === 'tag' && !searching);
	const inTrash = $derived(shown === 'trash' && !searching);
	const inSettings = $derived(shown === 'settings' && !searching);
	const inTags = $derived(shown === 'tags');
	/** A list of bookmarks: a folder's, a tag's, all of them, or a search's results. */
	const inBookmarks = $derived(!inTrash && !inSettings && !inTags);
	/** The main pane's heading: a folder's path, or only its name in a narrow window, where there's room for little. */
	const heading = $derived(
		searching ? 'Search results' : inAll ? 'All bookmarks' : inTags ? 'Tags' : inTag ? (liveTag(lib.library, chosenTag)?.name ?? '') : inTrash ? 'Trash' : inSettings ? 'Settings' : columns === 1 ? (liveFolder(lib.library, folderId)?.name ?? '') : folderPath(lib.library, folderId)
	);
	/** Whether the side panel's All bookmarks and Unsorted tabs stand in for the heading: a search covers both. */
	const placeTabs = $derived(inSidePanel && !searching);
	const unsortedCount = $derived(bookmarksIn(lib.library, UNSORTED_ID).length);
	const trashCount = $derived.by(() => {
		const t = trashContents(lib.library);
		return t.folders.length + t.bookmarks.length;
	});
	const allCount = $derived(allBookmarks(lib.library, 'manual').length);
	const tagTotal = $derived(liveTags(lib.library).length);
	/** How many tags the Tags page lists: those the box finds, or all. */
	const tagsFound = $derived(inTags && query.trim() ? tagsMatching(lib.library, query).length : tagTotal);
	const bookmarks = $derived(
		searching
			? search(lib.library, query)
			: inAll
				? allBookmarks(lib.library, allSort.sort)
				: inTag
					? bookmarksTagged(lib.library, chosenTag, tagSort.sort)
					: bookmarksIn(lib.library, folderId)
	);
	/** How many bookmarks each folder inside the open one shows: whole rows of cards in 1, 2, 3, 4 or 6 columns. */
	const GROUP_SIZE = 12;
	/** The folders inside the open one, listed below its own bookmarks. */
	const groups = $derived(inFolder ? folderGroups(lib.library, folderId, GROUP_SIZE) : []);
	/** Every bookmark on the page, in order: the list's, then each group's. */
	const onPage = $derived([...bookmarks, ...groups.flatMap((g) => g.bookmarks)]);
	const pageOrder = $derived(onPage.map((b) => b.id));
	/** The list's sort. */
	const sort = $derived<Sort>(inAll ? allSort.sort : inTag ? tagSort.sort : (liveFolder(lib.library, folderId)?.sort ?? 'date-desc'));
	/** Whether the list has a sort to choose: search results have an order of their own. */
	const canSort = $derived(inTags ? tagTotal > 1 : inBookmarks && !searching && bookmarks.length > 1);
	/** What the list shows: when it changes, the list starts again from its first rows. */
	const listView = $derived(searching ? `search:${query}` : `${shown}:${inFolder ? folderId : inTag ? chosenTag : ''}:${sort}`);
	let list: BookmarkList | undefined = $state();
	/** The bookmark in the edit panel, until it is deleted or moved to Trash. */
	const edited = $derived.by(() => {
		const b = editing ? lib.library.bookmarks.get(editing) : undefined;
		return b && !b.deleted && !bookmarkInTrash(lib.library, b) ? b : undefined;
	});
	/** What the edit pane shows: the bookmark being edited, or the new one being added. */
	const inPane = $derived(edited ?? (adding === null ? undefined : draftBookmark(adding)));
	/** Which folder or bookmark has its menu open, from the trigger's place in the tree or list. */
	const menuFolder = $derived.by(() => {
		const t = menu.current?.trigger;
		if (t?.dataset.place === 'Unsorted') return UNSORTED_ID;
		if (t?.dataset.place) return null;
		return t?.closest<HTMLElement>('[role="treeitem"]')?.dataset.id ?? null;
	});
	const menuBookmark = $derived(menu.current?.trigger.dataset.bookmark ?? null);
	const menuTrash = $derived(menu.current?.trigger.dataset.trash ?? null);
	const trashPlaceMenuOpen = $derived(menu.current?.trigger.dataset.place === 'Trash');
	const menuTag = $derived(menu.current?.trigger.dataset.tag ?? null);
	/** The chosen bookmarks still on the page, in its order, and the chosen folders that can still move. */
	const chosenBookmarks = $derived(selection.kind === 'bookmark' ? pageOrder.filter((id) => selection.ids.has(id)) : []);
	const chosenFolders = $derived(selection.kind === 'folder' ? topmostFolders(lib.library, selection.ids) : []);
	/** How many folders are ticked: what the bar shows, though a batch acts only on the topmost (the rest go along). */
	const tickedFolders = $derived(selection.kind === 'folder' ? [...selection.ids].filter((id) => id !== UNSORTED_ID && liveFolder(lib.library, id)).length : 0);

	/** Which folders or bookmarks are chosen, as one value to compare. */
	const chosenKey = $derived([selection.kind, ...selection.ids].join());

	const narrow = $derived(columns === 1);
	/** The folders as a pane beside the list; narrow windows have the drawer instead, and the side panel has neither. */
	const treeInPane = $derived(!narrow);
	const hasDrawer = $derived(narrow && !inSidePanel);
	const drawerShown = $derived(hasDrawer && drawerOpen);
	setFrame({
		get fills() {
			return narrow;
		}
	});
	/** Move to… or Merge into… in the frame; where the frame fills the window they open over it as dialogs. */
	const inFrame = $derived(!narrow && (dialog?.kind === 'move' || dialog?.kind === 'merge-tag') ? dialog : null);
	/** While bookmarks are being moved, the panel's folders are the ones to use: the sidebar's are covered and inert. */
	const sidebarCovered = $derived(treeInPane && inFrame?.kind === 'move' && inFrame.what === 'bookmark');
	/** What the frame is moving, for shading its row: a batch's rows are ticked already. */
	const movingOne = $derived(inFrame?.kind === 'move' && inFrame.ids.length === 1 ? { what: inFrame.what, id: inFrame.ids[0]! } : null);
	/** In a narrow window the list stays under the edit panel, which slides over it, so it keeps its place. */
	const showList = $derived(columns === 3 || (columns === 2 && !inPane && !inFrame) || narrow);
	const showEdit = $derived(!!inPane && (!narrow || pane === 'edit'));
	/** The sidebar's width, fitted to this window. */
	const treeWidth = $derived(fitWidth(sidebar.width, SIDEBAR.min, sidebarMax(width)));
	const showFrame = $derived(!narrow && (showEdit || !!inFrame));
	/** With the list beside it, the frame has a width of its own, which the person can change. */
	const frameBeside = $derived(showFrame && showList);
	const editWidthMax = $derived(editMax(width, treeInPane ? treeWidth : 0));
	const editWidth = $derived(fitWidth(editPane.width, EDIT_PANE.min, editWidthMax));
	/** Whether the list's pane is too narrow for its toolbar's Sort and Display to have words as well as icons. */
	const iconsOnly = $derived(narrow || width - (treeInPane ? treeWidth : 0) - (frameBeside ? editWidth : 0) < 480);
	/** The panes in view side by side: wide windows show the frame only while something is open in it. */
	const gridColumns = $derived(
		[treeInPane && `${treeWidth}px`, showList && 'minmax(0, 1fr)', showFrame && (showList ? `${editWidth}px` : 'minmax(0, 1fr)')]
			.filter(Boolean)
			.join(' ')
	);

	onMount(() => {
		// The side panel opens the manager on Settings, at its Backups, or on a folder.
		const atBackups = location.hash === '#backups';
		if (location.hash === '#settings' || atBackups) view = 'settings';
		const hashFolder = /^#folder=(.+)$/.exec(location.hash)?.[1];
		if (hashFolder) chooseFolder(decodeURIComponent(hashFolder));
		void platform.pages?.allowed().then((v) => (imagesAllowed = v));
		let stop = () => {};
		let stopSync = () => {};
		let stopBackups = () => {};
		let stopRequests = () => {};
		lib.open().then(async (s) => {
			stop = s;
			// The page's own loader (boot-loader.css) has shown since the first paint; the app takes over here.
			document.getElementById('boot-loader')?.remove();
			if (lib.phase !== 'ready') return;
			platform.testHook?.({ lib, sync, backups });
			if (view === 'folder') reveal(chosenFolder);
			stopRequests = platform.beside?.watchRequests?.(showRequest) ?? stopRequests;
			// Saved before sync starts, so the first sync takes it along.
			await saveShared();
			stopBackups = backups.start();
			// Once the folder has been looked at, since what it needs makes the section taller.
			if (atBackups) void backups.check().then(() => showSettings('backups'));
			if (sync) stopSync = await sync.start();
		});
		return () => {
			stop();
			stopSync();
			stopBackups();
			stopRequests();
		};
	});

	// One pane at a time, the window scrolls: keep rows reached by keyboard below the sticky toolbar there too.
	$effect(() => {
		if (columns >= 2) return;
		const root = document.documentElement;
		root.style.scrollPaddingTop = `${toolbarHeight}px`;
		return () => (root.style.scrollPaddingTop = '');
	});

	// Offers a newer version of the app once one is out. It never reloads by itself.
	$effect(() => {
		if (platform.update?.ready) toasts.stay({ kind: 'update', label: 'Bookmarks was updated', text: 'Refresh to use the new version.' }, { label: 'Refresh', run: () => void refresh() });
	});

	/** Reloads into the new version once the open bookmark's edits are saved; with an address that can't be, stays on it. */
	async function refresh() {
		if (editPanel && !(await editPanel.finish())) return;
		platform.update?.reload();
	}

	// Read pages for missing images and titles whenever the library changes (an import, a save, another device's
	// edits). The finder skips pages it has read lately, so most runs find nothing to do.
	$effect(() => {
		if (lib.phase === 'ready' && imagesAllowed && lib.library) void finder?.run();
	});

	/**
	 * Saves a page shared to the app as it opened into Unsorted, then shows it in the edit pane over its folder
	 * (Unsorted, or the folder it was already in), so it can be filed straight away.
	 */
	async function saveShared() {
		const shared = await platform.takeShared?.();
		if (shared === undefined) return;
		if (shared === null) {
			toasts.show({ kind: 'problem', label: 'Nothing to save', text: 'What was shared has no web address.' });
			return;
		}
		try {
			let id = '';
			let existing: BookmarkRecord | undefined;
			await lib.apply((l, now, newId) => {
				const saved = savePage(l, shared, UNSORTED_ID, now, (id = newId()));
				existing = saved.existing;
				return saved.change;
			});
			const folder = existing ? homeOf(lib.library, existing) : UNSORTED_ID;
			chooseFolder(folder);
			reveal(folder);
			tellSaved(existing ?? lib.library.bookmarks.get(id), !!existing);
			void edit(existing?.id ?? id);
		} catch (e) {
			toasts.show({ kind: 'problem', label: 'Page not saved', text: (e as Error).message });
		}
	}

	/** Says where a page was saved, or where it already was. */
	function tellSaved(b: BookmarkRecord | undefined, existing: boolean) {
		const folder = b ? folderPath(lib.library, homeOf(lib.library, b)) : 'Unsorted';
		toasts.show({ kind: 'saved', label: existing ? `Already in ${folder}` : `Saved to ${folder}`, item: b && shownTitle(b) });
	}

	/**
	 * Shows what the browser's menu or a shortcut asked this side panel for: the page in view in the Save tab, to choose a
	 * folder for; or a link just saved, so it can be filed straight away, in the Library tab with the bookmark in the edit
	 * pane, over Unsorted for a new one and All bookmarks for one saved before.
	 */
	async function showRequest(request: PanelRequest) {
		if (request.kind === 'library') {
			await openLibrarySearch();
			return;
		}
		if (request.kind === 'choose') {
			tab = 'save';
			await tick();
			await quickSave?.choose(request.page);
			return;
		}
		if (request.kind === 'pictures') {
			await quickSave?.takePictures(request.page);
			return;
		}
		if (request.kind === 'failed') {
			toasts.show({ kind: 'problem', label: 'Link not saved', text: 'Right-click the link and try again.' });
			return;
		}
		const b = await lib.bookmark(request.id);
		tab = 'library';
		openPlace(request.kind === 'exists' ? 'all' : 'unsorted');
		tellSaved(b, request.kind === 'exists');
		void edit(request.id);
	}

	/** Asks for leave to read saved pages for their images. It must be the first thing the click does. */
	async function allowImages() {
		imagesAllowed = (await platform.pages?.allow()) ?? false;
		toasts.show(
			imagesAllowed
				? { kind: 'done', label: 'Page images are on', text: "They'll appear as they're found." }
				: { kind: 'info', label: 'Page images stay off', text: "Bookmarks show their site's first letter." }
		);
	}

	/** Opens the folders around `id`, so a folder chosen elsewhere (a new folder, a move) can be seen. */
	function reveal(id: string) {
		let f = lib.library.folders.get(id);
		while (f?.parentId) {
			expanded.add(f.parentId);
			f = lib.library.folders.get(f.parentId);
		}
	}

	/** Lets go of a Move to… or Merge into… in the frame, changing nothing, as something else is opened. */
	function dropFrame() {
		if (inFrame) dialog = null;
	}

	// A move of the chosen bookmarks follows them as they're ticked, unticked or deleted, until none are left. Any other
	// move in the frame is for what it opened with: it goes when what's chosen changes, or any of it is deleted.
	$effect(() => {
		if (inFrame?.kind !== 'move') return;
		const { what, ids, chosen, batch } = inFrame;
		const live = (id: string) => {
			if (what === 'folder') return !!liveFolder(lib.library, id);
			const b = lib.library.bookmarks.get(id);
			return !!b && !b.deleted && !bookmarkInTrash(lib.library, b);
		};
		if (chosen === chosenKey && ids.every(live)) return;
		const left = batch && what === 'bookmark' ? (chosen === chosenKey ? ids : chosenBookmarks).filter(live) : [];
		if (!left.length) return dropFrame();
		// Changed in place, so the panel keeps its filter, scroll and open folders.
		inFrame.ids = left;
		inFrame.chosen = chosenKey;
	});

	function chooseFolder(id: string) {
		dropFrame();
		if ((id !== chosenFolder || view !== 'folder') && selection.kind === 'bookmark') selection.clear();
		chosenFolder = id;
		view = 'folder';
		query = '';
	}

	/** Opens a folder from its group below the open one's bookmarks, from its top, with focus on the list's heading. */
	async function openGroup(id: string) {
		chooseFolder(id);
		reveal(id);
		await tick();
		const heading = document.getElementById('list-heading');
		(narrow ? window : heading?.closest('.list-pane'))?.scrollTo(0, 0);
		heading?.focus({ preventScroll: true });
	}

	/** Opens a place from the sidebar's top (All bookmarks, Unsorted, Tags, Trash, Settings); in a narrow window the drawer closes. */
	function openPlace(place: 'all' | 'unsorted' | 'tags' | 'trash' | 'settings') {
		dropFrame();
		if (place === 'unsorted') chooseFolder(UNSORTED_ID);
		else {
			if (selection.kind === 'bookmark') selection.clear();
			view = place;
			query = '';
			if (place !== 'all') dropEdit();
		}
		if (inSidePanel) window.scrollTo(0, 0);
		else if (narrow) {
			pane = 'list';
			closeDrawer('list');
		}
	}

	/** Opens a tag's bookmarks, from every folder; in a narrow window the drawer closes. */
	function openTag(id: string) {
		dropFrame();
		if (selection.kind === 'bookmark') selection.clear();
		chosenTag = id;
		view = 'tag';
		query = '';
		if (narrow) {
			pane = 'list';
			closeDrawer('list');
		}
	}

	/** The side panel's way from a tag on a row to its bookmarks: a search for its name. */
	function searchTag(id: string) {
		setQuery(liveTag(lib.library, id)?.name ?? '');
		window.scrollTo(0, 0);
		searchInput?.focus();
	}

	/** From the side panel's list back to the search box, going on with the key pressed there: a character, or Backspace. */
	function backToSearch(key: string) {
		searchInput?.focus();
		if (key === 'Backspace') setQuery([...query].slice(0, -1).join(''));
		else if (key) setQuery(query + key);
	}

	/** In the side panel, Down goes from the search box to the links, and Enter opens the top result. */
	function onPanelSearchKey(e: KeyboardEvent) {
		if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
		if (e.key === 'ArrowDown') list?.focusFromSearch();
		else if (e.key === 'Enter' && searching && bookmarks[0]) bookmarkHandlers.open(bookmarks[0]);
		else return;
		e.preventDefault();
	}

	/** From a tag's bookmarks back to the Tags page, with focus on the tag's row. */
	async function backToTags() {
		dropFrame();
		const from = chosenTag;
		if (selection.kind === 'bookmark') selection.clear();
		view = 'tags';
		query = '';
		dropEdit();
		await tick();
		(document.querySelector<HTMLElement>(`[data-tag-row="${from}"]`) ?? document.getElementById('list-heading'))?.focus();
	}

	/** Opens Settings, at one of its sections when asked: here, or in the manager when this is the side panel. */
	async function openSettings(at?: 'sync' | 'backups') {
		if (platform.beside && platform.openManager) return platform.openManager(at === 'backups' ? 'backups' : 'settings');
		openPlace('settings');
		if (at) await showSettings(at);
	}

	async function showSettings(at: 'sync' | 'backups') {
		await tick();
		document.getElementById(`${at}-settings`)?.scrollIntoView({ block: 'nearest' });
	}

	async function edit(id: string) {
		// Opened from the keyboard (the trigger shows a focus ring), the heading shows one too; after a click or tap, not.
		const keyboard = !!document.activeElement?.matches(':focus-visible');
		editTop = Math.max(0, tabsEl?.getBoundingClientRect().bottom ?? 0);
		dropFrame();
		editing = id;
		adding = null;
		pane = 'edit';
		list?.show([id]);
		await tick();
		if (frameBeside) list?.keepInView(id);
		// The pane's heading: no field takes focus, so the on-screen keyboard doesn't come up.
		document.getElementById('edit-panel')?.querySelector<HTMLElement>('[data-pane-focus]')?.focus(keyboard ? undefined : { focusVisible: false });
	}

	/** Opens the edit pane on a new bookmark, in the folder in view (Unsorted from All bookmarks or a tag). */
	async function add() {
		editTop = Math.max(0, tabsEl?.getBoundingClientRect().bottom ?? 0);
		dropFrame();
		editing = null;
		adding = inAll || inTag ? UNSORTED_ID : folderId;
		// From Trash, go to the folder it starts in: the edit pane is only open beside bookmarks.
		if (!inBookmarks) chooseFolder(adding);
		pane = 'edit';
		await tick();
		// The address, since a new bookmark needs one before anything else saves.
		document.getElementById('edit-panel')?.querySelector<HTMLElement>('input[type="url"]')?.focus();
	}

	/** A new bookmark was added from the edit pane: edit it from now on, and show where it was saved. */
	function created(id: string) {
		const b = lib.library.bookmarks.get(id);
		// All bookmarks already shows it; from a folder or tag, go where it was saved.
		if (b && !inAll) chooseFolder(b.folderId);
		// Closed, or another bookmark opened, while it was being added.
		if (adding === null) return;
		adding = null;
		editing = id;
	}

	async function closeEdit() {
		const id = editing;
		const beside = frameBeside;
		editing = null;
		adding = null;
		pane = 'list';
		if (id) list?.show([id]);
		await tick();
		document.querySelector<HTMLElement>(id ? `[data-bookmark="${id}"]` : 'button.add')?.focus();
		if (id && beside) list?.keepInView(id);
	}

	/**
	 * Closes the edit pane as the main pane goes to something other than bookmarks (Tags, Trash, Settings), leaving focus
	 * where it is. The pane saves what's left as it goes.
	 */
	function dropEdit() {
		editing = null;
		adding = null;
		pane = 'list';
	}

	/** Searches; clearing a search made over Trash goes back to it, so the edit pane closes. */
	function setQuery(value: string) {
		dropFrame();
		query = value;
		if (!inBookmarks) dropEdit();
	}

	/** A swipe left on the open drawer or its scrim pushes it shut, following the finger. */
	const swipeDrawerShut = () => ({
		direction: 'left' as const,
		width: () => drawerEl?.offsetWidth ?? 0,
		enabled: () => drawerShown && !drag.current,
		onmove: (d: number) => (drawerPull = 1 - Math.min(1, Math.max(0, d / (drawerEl?.offsetWidth || 1)))),
		onend: (commit: boolean) => {
			drawerPull = null;
			if (commit) void closeDrawer('button');
		}
	});

	/** Takes the open drawer's Back entry off when it closes some other way. */
	let closeDrawerOnBack = () => {};

	function hideDrawer() {
		drawerOpen = false;
		closeDrawerOnBack();
		closeDrawerOnBack = () => {};
	}

	/** Opens the folders drawer in a narrow window, with focus on the open place or folder. */
	async function openDrawer() {
		drawerOpen = true;
		closeDrawerOnBack = back.open(() => void closeDrawer('button'));
		await tick();
		document.querySelector<HTMLElement>('#folders-pane [aria-current="page"], #folders-pane [role="tree"] [tabindex="0"]')?.focus();
	}

	/**
	 * Ignores the rest of a double-click whose first click closed the drawer: the second lands on what was under it, and
	 * could open a bookmark. A second is longer than a double-click takes, and single clicks still work meanwhile.
	 */
	function ignoreSecondClick() {
		const ignore = (e: MouseEvent) => {
			if (e.detail < 2) return;
			e.stopPropagation();
			e.preventDefault();
		};
		window.addEventListener('mousedown', ignore, { capture: true });
		window.addEventListener('click', ignore, { capture: true });
		setTimeout(() => {
			window.removeEventListener('mousedown', ignore, { capture: true });
			window.removeEventListener('click', ignore, { capture: true });
		}, 1000);
	}

	/** Closes the drawer, with focus on the list's heading (after choosing a folder) or back on the folders button. */
	async function closeDrawer(focus: 'list' | 'button') {
		hideDrawer();
		ignoreSecondClick();
		await tick();
		document.getElementById(focus === 'list' ? 'list-heading' : 'folders-button')?.focus();
	}

	/**
	 * Whether Escape closes the edit pane: from anywhere in the window beside the folders, unless something nearer (a
	 * menu, a dialog, a drag) takes it. In a narrow window `SlideLayer` handles its own.
	 */
	const escapeClosesEdit = () =>
		showEdit && !narrow && !menu.current && !drag.current && !document.querySelector('dialog[open]');

	async function onWindowKey(e: KeyboardEvent) {
		if (e.key === 'Escape' && !e.defaultPrevented && !e.isComposing && escapeClosesEdit()) {
			e.preventDefault();
			// Chosen items are let go first, wherever focus is; the next Escape closes the pane.
			if (selection.active('bookmark') || selection.active('folder')) selection.clear();
			else void editPanel?.close();
			return;
		}
		const t = e.target as HTMLElement;
		if (e.key !== '/' || (dialog && !inFrame) || t.closest('input, textarea, select, [contenteditable]')) return;
		e.preventDefault();
		await openLibrarySearch();
	}

	/** Puts focus in the search, which in the side panel is in its Library tab. */
	async function openLibrarySearch() {
		if (tab !== 'library') {
			tab = 'library';
			await tick();
		}
		searchInput?.focus();
	}

	/** A pair of the side panel's tabs: Left and Right (and Home and End) move between them and open the one moved to. */
	function onTabKey<T extends string>(e: KeyboardEvent, [first, last]: readonly [T, T], open: (key: T) => void) {
		const next = { ArrowLeft: first, ArrowRight: last, Home: first, End: last }[e.key];
		if (!next) return;
		e.preventDefault();
		open(next);
		document.getElementById(`${next}-tab`)?.focus();
	}

	/** Applies a change, showing its error as a toast instead of throwing. Resolves to whether it worked. */
	async function attempt(edit: (l: Library, now: string) => Change): Promise<boolean> {
		try {
			await lib.apply(edit);
			return true;
		} catch (e) {
			toasts.show({ kind: 'problem', label: 'Change not saved', text: (e as Error).message });
			return false;
		}
	}

	/**
	 * After something leaves the tree or the list, puts focus on what took its place, if focus was lost with it: the
	 * tree's current folder, or the bookmark now at `index` (the list's heading when it's empty).
	 */
	async function refocus(where: 'tree' | 'list', index = 0) {
		await tick();
		if (document.activeElement && document.activeElement !== document.body) return;
		if (where === 'tree') {
			document.querySelector<HTMLElement>('[role="tree"] [tabindex="0"]')?.focus();
			return;
		}
		const buttons = [...document.querySelectorAll<HTMLElement>('.list-pane [data-menu-button]')];
		const heading = inSidePanel && !searching ? `${shown === 'all' ? 'all' : 'unsorted'}-tab` : 'list-heading';
		(buttons[Math.min(index, buttons.length - 1)] ?? document.getElementById(heading))?.focus();
	}

	/** Opens Move to…; in the frame beside the list, which narrows, a row it's for that was in view stays in view. */
	async function openMove(what: SelectionKind, ids: string[]) {
		const seen = what === 'bookmark' ? ids.find(rowInView) : undefined;
		const chosen = what === 'folder' ? chosenFolders : chosenBookmarks;
		const keyboard = !!document.activeElement?.matches(':focus-visible');
		dialog = { kind: 'move', what, ids, chosen: chosenKey, batch: ids.join() === chosen.join(), keyboard };
		await tick();
		if (seen && frameBeside) list?.keepInView(seen);
	}

	function rowInView(id: string): boolean {
		const r = document.querySelector(`li[data-drop-id="${CSS.escape(id)}"]`)?.getBoundingClientRect();
		return !!r && r.bottom > toolbarHeight && r.top < innerHeight;
	}

	/**
	 * Move to… closed: focuses what moved, or, when nothing did, what it opened from (its row, if that was taken away).
	 * Leaving without moving lets go of the chosen items it was for, unless `keep`.
	 */
	async function closeMove({ keep = false } = {}) {
		const after = afterMove;
		afterMove = null;
		if (after) {
			// Showing where things went may have closed it already.
			if (dialog?.kind === 'move') dialog = null;
			await tick();
			await after();
			return;
		}
		if (dialog?.kind !== 'move') return;
		const { what, ids, batch } = dialog;
		const seen = what === 'bookmark' && frameBeside ? ids.find(rowInView) : undefined;
		dialog = null;
		if (batch && !keep) selection.clear();
		await tick();
		await focusChosen(what, ids);
		if (seen) list?.keepInView(seen);
	}

	/** Lets go of what's chosen, from the selection bar, which goes with it. */
	async function clearSelection() {
		const { kind } = selection;
		const ids = kind === 'folder' ? chosenFolders : chosenBookmarks;
		selection.clear();
		await tick();
		if (kind) await focusChosen(kind, ids);
	}

	/** If focus was lost, puts it on one of the items that were chosen: one in view, so the list doesn't jump, else the first. */
	async function focusChosen(what: SelectionKind, ids: readonly string[]) {
		if (document.activeElement && document.activeElement !== document.body) return;
		const id = (what === 'bookmark' && ids.find(rowInView)) || ids[0];
		if (id) await focusMoved(what, [id]);
		else await refocus(what === 'folder' ? 'tree' : 'list');
	}

	const folderHandlers: FolderHandlers = {
		newFolder: (parentId) => (dialog = { kind: 'new-folder', parentId }),
		rename: (id) => (dialog = { kind: 'rename-folder', id }),
		changeIcon: (id) => (dialog = { kind: 'folder-icon', id }),
		move: (id) => openMove('folder', [id]),
		moveBy: (id, delta) => reorderFolder(id, delta),
		select: (id) => selection.start('folder', id),
		sort: (id: string, sort: Sort) => void attempt((l, now) => setSort(l, id, sort, now)),
		trash: async (id) => {
			const name = liveFolder(lib.library, id)?.name ?? '';
			if (!(await attempt((l, now) => trashFolder(l, id, now)))) return;
			toasts.show({ kind: 'trash', label: 'Moved to Trash', item: name }, { label: 'Undo', run: () => void attempt((l, now) => restoreFolder(l, id, now)) });
			refocus('tree');
		},
		toggle: (id) => void (expanded.delete(id) || expanded.add(id))
	};

	async function trashBookmarkAndTell(id: string) {
		const b = lib.library.bookmarks.get(id);
		if (!b) return;
		const index = pageOrder.indexOf(id);
		if (!(await attempt((l, now) => trashBookmark(l, id, now)))) return;
		toasts.show({ kind: 'trash', label: 'Moved to Trash', item: shownTitle(b) }, { label: 'Undo', run: () => void attempt((l, now) => restoreBookmark(l, id, now)) });
		refocus('list', Math.max(index, 0));
	}

	/** Where the bookmark being moved was in the list, for focus when the side panel's list loses it. */
	let moveIndex = 0;

	const bookmarkHandlers: BookmarkHandlers = {
		open: (b: BookmarkRecord) => window.open(b.url, '_blank', 'noopener,noreferrer'),
		copyLink: (b: BookmarkRecord) =>
			navigator.clipboard.writeText(b.url).then(
				() => toasts.show({ kind: 'copied', label: 'Link copied', item: shownTitle(b) }),
				() => toasts.show({ kind: 'problem', label: 'Link not copied', text: 'Open the bookmark to copy its address.' })
			),
		edit,
		move: (id) => {
			moveIndex = pageOrder.indexOf(id);
			openMove('bookmark', [id]);
		},
		moveBy: (id, delta) => reorderBookmark(id, delta),
		select: inSidePanel ? undefined : (id) => selection.start('bookmark', id),
		trash: trashBookmarkAndTell
	};

	/** The batch actions for the chosen folders or bookmarks, from the selection bar or a chosen item's menu. */
	function batch(kind: SelectionKind): BatchHandlers {
		const ids = () => (kind === 'folder' ? chosenFolders : chosenBookmarks);
		const noun = (n: number) => `${n} ${kind === 'folder' ? (n === 1 ? 'folder' : 'folders') : n === 1 ? 'bookmark' : 'bookmarks'}`;
		return {
			move: () => openMove(kind, ids()),
			clear: () => selection.clear(),
			trash: async () => {
				const chosen = ids();
				const index = kind === 'bookmark' ? pageOrder.indexOf(chosen[0]!) : 0;
				const trash = kind === 'folder' ? trashFolders : trashBookmarks;
				const restore = kind === 'folder' ? restoreFolders : restoreBookmarks;
				if (!chosen.length || !(await attempt((l, now) => trash(l, chosen, now)))) return;
				selection.clear();
				toasts.show({ kind: 'trash', label: 'Moved to Trash', item: noun(chosen.length) }, { label: 'Undo', run: () => void attempt((l, now) => restore(l, chosen, now)) });
				refocus(kind === 'folder' ? 'tree' : 'list', Math.max(index, 0));
			}
		};
	}
	const folderBatch = batch('folder');
	const bookmarkBatch = batch('bookmark');

	function folderMenu(id: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) {
		const f = liveFolder(lib.library, id);
		if (!f) return;
		if (selection.has('folder', id) && tickedFolders > 1) {
			menu.open({ label: `Actions for ${tickedFolders} folders`, items: batchActions(tickedFolders, 'folder', folderBatch), at, trigger, keyboard });
		} else menu.open({ label: `Actions for ${f.name}`, items: folderActions(f, folderPlace(id), treeFolders(lib.library, id).length ? expanded.has(id) : null, folderHandlers), at, trigger, keyboard });
	}

	function bookmarkMenu(id: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) {
		const b = lib.library.bookmarks.get(id);
		if (!b) return;
		if (selection.has('bookmark', id) && chosenBookmarks.length > 1) {
			menu.open({ label: `Actions for ${chosenBookmarks.length} bookmarks`, items: batchActions(chosenBookmarks.length, 'bookmark', bookmarkBatch), at, trigger, keyboard });
		} else menu.open({ label: `Actions for ${shownTitle(b)}`, items: bookmarkActions(b, inSidePanel ? null : bookmarkPlace(id), bookmarkHandlers), at, trigger, keyboard });
	}

	/** The tag listed after this one on the Tags page (else before), to focus once it's gone; null when it's the only one. */
	function tagNeighbour(id: string): string | null {
		const ids = [...document.querySelectorAll<HTMLElement>('[data-tag-row]')].map((el) => el.dataset.tagRow!);
		const at = ids.indexOf(id);
		return at < 0 ? null : (ids[at + 1] ?? ids[at - 1] ?? null);
	}

	const tagHandlers: TagHandlers = {
		rename: (id) => (dialog = { kind: 'rename-tag', id, name: liveTag(lib.library, id)?.name ?? '', next: tagNeighbour(id) }),
		merge: (id) => (dialog = { kind: 'merge-tag', id, name: liveTag(lib.library, id)?.name ?? '', next: tagNeighbour(id) }),
		remove: (id) => {
			const t = liveTag(lib.library, id);
			if (t) dialog = { kind: 'delete-tag', id, name: t.name, count: bookmarksTagged(lib.library, id, 'manual').length, next: tagNeighbour(id) };
		}
	};

	function tagMenu(id: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) {
		const t = liveTag(lib.library, id);
		if (t) menu.open({ label: `Actions for ${t.name}`, items: tagActions(t, tagTotal, tagHandlers), at, trigger, keyboard });
	}

	/** If focus went with a tag that left the Tags page, puts it on the row of `next` (its neighbour), else the heading. */
	async function refocusTags(next: string | null) {
		await tick();
		if (document.activeElement && document.activeElement !== document.body) return;
		const row = next ? document.querySelector<HTMLElement>(`[data-tag-row="${CSS.escape(next)}"]`) : null;
		(row ?? document.getElementById('list-heading'))?.focus();
	}

	function tagMerged(fromName: string, into: TagRecord) {
		toasts.show({ kind: 'tag', label: `Merged into ${into.name}`, item: fromName });
	}

	/** A tag dialog opened from a row's menu closed: if focus went with it, back to the tag's row, or what took its place. */
	function closeTagDialog(next: string | null) {
		const from = dialog?.kind === 'merge-tag' || dialog?.kind === 'rename-tag' ? dialog.id : null;
		dialog = null;
		refocusTags(from && liveTag(lib.library, from) ? from : next);
	}

	/** Deletes the tags that are unused now, whatever the search box shows. */
	async function deleteUnused() {
		let gone = 0;
		await lib.apply((l, now) => {
			const change = deleteTags(l, unusedTags(l).map((t) => t.id), now);
			gone = change.tags?.length ?? 0;
			return change;
		});
		toasts.show({ kind: 'trash', label: 'Deleted unused tags', item: `${gone} ${gone === 1 ? 'tag' : 'tags'}` });
	}

	function setFolderSort(s: Sort, id = folderId) {
		void attempt((l, now) => setSort(l, id, s, now));
	}

	/** The list's Sort button: tags on the Tags page, bookmarks anywhere else. */
	const sortLabel = $derived(inTags ? TAG_SORT_LABELS[tagListSort.sort] : SORT_LABELS[sort]);
	const sortMenuLabel = $derived(inTags ? 'Sort tags' : 'Sort bookmarks');

	function sortMenu(e: MouseEvent & { currentTarget: HTMLButtonElement }) {
		const trigger = e.currentTarget;
		if (inTags) {
			menu.open({ label: 'Sort tags', items: tagSortItems(tagListSort.sort, (s) => tagListSort.set(s)), at: { kind: 'below', rect: trigger.getBoundingClientRect() }, trigger, keyboard: e.detail === 0 });
			return;
		}
		const items = inAll
			? sortItems(sort, (s) => allSort.set(s), LIST_SORTS)
			: inTag
				? sortItems(sort, (s) => tagSort.set(s), LIST_SORTS)
				: sortItems(sort, (s) => setFolderSort(s));
		menu.open({ label: 'Sort bookmarks', items, at: { kind: 'below', rect: trigger.getBoundingClientRect() }, trigger, keyboard: e.detail === 0 });
	}

	const displayMenuItems = $derived(displayItems(display.current, (change) => display.set(change)));

	function displayMenu(e: MouseEvent & { currentTarget: HTMLButtonElement }) {
		const trigger = e.currentTarget;
		menu.open({
			label: 'Display',
			// Read as the menu draws, so its ticks follow the choices made while it's open.
			get items() {
				return displayMenuItems;
			},
			at: { kind: 'below', rect: trigger.getBoundingClientRect() },
			trigger,
			keyboard: e.detail === 0
		});
	}

	/** How the top-level folders are listed in the sidebar. */
	const folderSort = $derived(topFolderSort(lib.library));

	function setFoldersSort(s: FolderSort) {
		void attempt((l, now) => setTopFolderSort(l, s, now));
	}

	function folderSortMenu(e: MouseEvent & { currentTarget: HTMLButtonElement }) {
		const trigger = e.currentTarget;
		menu.open({ label: 'Sort folders', items: folderSortItems(folderSort, setFoldersSort), at: { kind: 'below', rect: trigger.getBoundingClientRect() }, trigger, keyboard: e.detail === 0 });
	}

	/**
	 * Puts folders at `index` among `parent`'s folders as shown. At the top level while it's listed by name, the move
	 * switches it to your own order first, starting from the order shown, and says so.
	 */
	async function placeShown(ids: string[], parent: string | null, index: number): Promise<boolean> {
		const switching = parent === null && folderSort !== 'manual';
		const ok = await attempt((l, now) => andThen(l, parent === null ? topToManual(l, now) : NO_CHANGE, (next) => placeFolders(next, ids, parent, index, now)));
		if (ok && switching) toasts.show({ kind: 'done', label: 'Folders are now in your own order' });
		return ok;
	}

	/** The way to put bookmarks in order when their folder has another sort: say so, and offer to switch. */
	function offerManual(id: string) {
		const f = liveFolder(lib.library, id);
		if (!f) return;
		toasts.show({ kind: 'info', label: `Sorted: ${SORT_LABELS[f.sort]}`, text: `To reorder ${f.name}, use Manual.` }, { label: 'Use Manual', run: () => setFolderSort('manual', id) });
	}

	/** With a folder open, the folder a bookmark on the page is in (that one, or one of the groups'), if it's in manual order. */
	function placeOf(id: string): { folder: string; manual: boolean } | null {
		const b = inFolder ? lib.library.bookmarks.get(id) : undefined;
		if (!b) return null;
		const folder = homeOf(lib.library, b);
		return { folder, manual: liveFolder(lib.library, folder)?.sort === 'manual' };
	}

	/** Whether all these bookmarks are in `folder` already. */
	function allIn(ids: string[], folder: string): boolean {
		return ids.every((id) => {
			const b = lib.library.bookmarks.get(id);
			return !b || homeOf(lib.library, b) === folder;
		});
	}

	function bookmarkPlace(id: string): Place | null {
		const at = placeOf(id);
		if (!at?.manual) return null;
		const siblings = bookmarksIn(lib.library, at.folder);
		return { index: siblings.findIndex((b) => b.id === id), count: siblings.length, across: display.current.layout === 'grid' || display.current.layout === 'masonry' };
	}

	function folderPlace(id: string): Place {
		const siblings = treeFolders(lib.library, parentFolder(lib.library, id));
		return { index: siblings.findIndex((f) => f.id === id), count: siblings.length };
	}

	/** Puts focus back where it was after a row moved, if the move lost it. */
	async function keepFocus(was: Element | null, fallback: string) {
		await tick();
		if (document.activeElement && document.activeElement !== document.body) return;
		const el = was?.isConnected ? (was as HTMLElement) : document.querySelector<HTMLElement>(fallback);
		el?.focus();
	}

	/** Moves a bookmark one place up or down in the folder's manual order (Move up and down, Alt+Up and Down). */
	async function reorderBookmark(id: string, delta: -1 | 1) {
		const at = placeOf(id);
		if (!at) return;
		const { folder } = at;
		if (!at.manual) {
			offerManual(folder);
			return;
		}
		const siblings = bookmarksIn(lib.library, folder);
		const to = siblings.findIndex((b) => b.id === id) + delta;
		if (to < 0 || to >= siblings.length) return;
		const was = document.activeElement;
		if (!(await attempt((l, now) => placeBookmarks(l, [id], folder, to, now)))) return;
		announcement = `Moved to ${to + 1} of ${siblings.length}.`;
		list?.show([id]);
		// Past the last one a group shows, it leaves the page: its Show all is next to where it went.
		keepFocus(was, `[data-bookmark="${id}"], [data-show-all="${folder}"]`);
	}

	/** Moves a folder one place up or down among its siblings. */
	async function reorderFolder(id: string, delta: -1 | 1) {
		const parent = parentFolder(lib.library, id);
		const siblings = treeFolders(lib.library, parent);
		const to = siblings.findIndex((f) => f.id === id) + delta;
		if (to < 0 || to >= siblings.length) return;
		const was = document.activeElement;
		if (!(await placeShown([id], parent, to))) return;
		announcement = `Moved to ${to + 1} of ${siblings.length}.`;
		keepFocus(was, `[role="treeitem"][data-id="${id}"]`);
	}

	/** The part of a drop area in the list's pane that's in view below the toolbar, for its outline. */
	function inView(rect: DOMRect): DOMRect {
		const pane = document.querySelector('.list-pane')?.getBoundingClientRect();
		if (!pane || rect.left < pane.left) return rect;
		const top = Math.max(rect.top, Math.max(pane.top, 0) + toolbarHeight);
		return new DOMRect(rect.left, top, rect.width, Math.max(0, Math.min(rect.bottom, pane.bottom, innerHeight) - top));
	}

	/** Where a drag can land: what each kind of row takes. */
	function resolveDrop(p: DragPayload, hit: DropHit): DropTarget | null {
		const at = { kind: hit.kind, id: hit.id, rect: hit.rect, axis: hit.axis };
		if (p.kind === 'bookmark') {
			if (hit.kind === 'folder') return inFolder && allIn(p.ids, hit.id) ? null : { ...at, rect: inView(hit.rect), where: 'inside' };
			const to = placeOf(hit.id);
			if (!to || p.ids.includes(hit.id)) return null;
			const where = dropZone(hit, { edges: true, inside: false })!;
			if (to.manual) return { ...at, where };
			if (allIn(p.ids, to.folder)) return { ...at, where, blocked: 'manual' };
			// Under another sort the row can't say where it goes, only which folder: the whole of its list takes it.
			const row = document.querySelector(`li[data-drop-id="${CSS.escape(hit.id)}"]`);
			const area = row?.closest('section[data-drop-id]') ?? row?.closest('ul');
			return { kind: 'folder', id: to.folder, rect: inView(area?.getBoundingClientRect() ?? hit.rect), axis: 'y', where: 'inside' };
		}
		if (hit.kind !== 'folder') return null;
		const inside = (id: string) => p.ids.includes(id) || p.ids.some((m) => descendants(lib.library, m).some((d) => d.id === id));
		if (inside(hit.id)) return null;
		const where = dropZone(hit, { edges: true, inside: hit.id !== UNSORTED_ID });
		return where ? { ...at, where } : null;
	}

	/** After bookmarks were dragged into another folder: lets go of them and says where they went, with Undo. */
	function tellDropped(p: DragPayload, folder: string, before: Library) {
		if (selection.kind === 'bookmark') selection.clear();
		toasts.show({ kind: 'moved', label: `Moved to ${folderPath(lib.library, folder)}`, item: p.label }, { label: 'Undo', run: () => void undoMove('bookmark', p.ids, folder, before) });
	}

	/** Puts back what was moved into `into`, says so to screen readers, and focuses it if focus went with the toast. */
	async function undoMove(what: SelectionKind, ids: readonly string[], into: string | null, before: Library, goBack?: () => void) {
		if (!(await attempt((l, now) => moveBack(l, before, ids, into, now)))) return;
		goBack?.();
		if (what === 'folder') ids.forEach(reveal);
		announcement = 'Moved back.';
		await tick();
		if (!document.activeElement || document.activeElement === document.body) await focusMoved(what, ids);
	}

	async function dropped(p: DragPayload, t: DropTarget) {
		if (t.blocked) {
			const at = placeOf(t.id);
			if (at) offerManual(at.folder);
			return;
		}
		const before = lib.library;
		const moving = new Set(p.ids);
		if (p.kind === 'bookmark' && t.kind === 'bookmark') {
			const folder = placeOf(t.id)?.folder;
			if (!folder) return;
			const index = bookmarksIn(lib.library, folder).filter((b) => !moving.has(b.id)).findIndex((b) => b.id === t.id) + (t.where === 'after' ? 1 : 0);
			const elsewhere = !allIn(p.ids, folder);
			if ((await attempt((l, now) => placeBookmarks(l, p.ids, folder, index, now))) && elsewhere) tellDropped(p, folder, before);
			return;
		}
		if (p.kind === 'bookmark') {
			if (!(await attempt((l, now) => moveBookmarks(l, p.ids, t.id, now)))) return;
			tellDropped(p, t.id, before);
			return;
		}
		// A folder dropped just below an open folder with folders in it goes in first, where the line shows it.
		const opensInto = t.where === 'after' && expanded.has(t.id) && childFolders(lib.library, t.id).length > 0;
		let parent: string | null;
		let index: number;
		if (t.where === 'inside' || opensInto) {
			parent = t.id;
			index = opensInto ? 0 : Number.MAX_SAFE_INTEGER;
		} else {
			parent = parentFolder(lib.library, t.id);
			index = treeFolders(lib.library, parent)
				.filter((f) => !moving.has(f.id))
				.findIndex((f) => f.id === t.id) + (t.where === 'after' ? 1 : 0);
		}
		if (!(await (t.where === 'inside' || opensInto ? attempt((l, now) => placeFolders(l, p.ids, parent, index, now)) : placeShown(p.ids, parent, index)))) return;
		if (parent) expanded.add(parent);
		p.ids.forEach(reveal);
	}

	const drag = new DragState({ resolve: resolveDrop, drop: (p, t) => void dropped(p, t) });

	/** "2 folders and 14 bookmarks": what a deletion takes, for its confirmation. */
	function whatGoes(c: Change): string {
		const part = (n: number, one: string, many: string) => (n ? `${n} ${n === 1 ? one : many}` : '');
		return [part(c.folders.length, 'folder', 'folders'), part(c.bookmarks.length, 'bookmark', 'bookmarks')].filter(Boolean).join(' and ') || 'Nothing';
	}

	/** Asks before deleting for good, saying what goes. `index` is the Trash row to focus afterwards. */
	function confirmDelete(title: string, label: string, change: (l: Library, now: string) => Change, index = 0) {
		const goes = whatGoes(change(lib.library, new Date().toISOString()));
		dialog = { kind: 'delete', title, label, change, index, message: `${goes} will be deleted for good, on every device. ${(sync && sync.phase !== 'off') || (backups.phase !== 'off' && backups.last) ? 'Only restoring a daily backup made before now can undo this.' : "This can't be undone."}` };
	}

	function trashMenu(kind: SelectionKind, id: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) {
		const name = kind === 'folder' ? (lib.library.folders.get(id)?.name ?? '') : shownTitle(lib.library.bookmarks.get(id)!);
		const index = [...document.querySelectorAll('[data-trash]')].findIndex((el) => (el as HTMLElement).dataset.trash === id);
		const items = trashActions({
			restore: async () => {
				if (!(await attempt((l, now) => (kind === 'folder' ? restoreFolder(l, id, now) : restoreBookmark(l, id, now))))) return;
				const l = lib.library;
				const where = kind === 'folder' ? parentFolder(l, id) : homeOf(l, l.bookmarks.get(id)!);
				if (kind === 'folder') reveal(id);
				toasts.show({ kind: 'restored', label: `Restored to ${where ? folderPath(l, where) : 'the top level'}`, item: name });
				refocusTrash(index);
			},
			remove: () => confirmDelete(`Delete "${name}" for good?`, 'Delete for good', (l, now) => deleteFromTrash(l, [id], now), index)
		});
		menu.open({ label: `Actions for ${name}`, items, at, trigger, keyboard });
	}

	/** The Trash place's menu: how Trash is listed, and Empty Trash. */
	function trashPlaceMenu(at: Anchor, trigger: HTMLElement, keyboard: boolean) {
		const items = trashPlaceActions(trashCount, trashSort.sort, {
			sort: (s) => trashSort.set(s),
			empty: () => confirmDelete('Empty Trash?', 'Empty Trash', emptyTrash)
		});
		menu.open({ label: 'Actions for Trash', items, at, trigger, keyboard });
	}

	/** After something leaves Trash, focus the row that took its place, or the heading when Trash is empty. */
	async function refocusTrash(index: number) {
		await tick();
		if (document.activeElement && document.activeElement !== document.body) return;
		const buttons = [...document.querySelectorAll<HTMLElement>('[data-trash]')];
		(buttons[Math.min(index, buttons.length - 1)] ?? document.getElementById('list-heading'))?.focus();
	}

	/** What every list of bookmarks on the page shares. */
	const listProps = $derived({
		library: lib.library,
		pageOrder,
		display: inSidePanel ? PANEL_DISPLAY : display.current,
		simple: inSidePanel,
		top: inSidePanel && searching ? (bookmarks[0]?.id ?? null) : null,
		atSearch: searchFocused,
		imageShapes,
		selected: inFrame ? (movingOne?.what === 'bookmark' ? movingOne.id : null) : (edited?.id ?? null),
		menuFor: menuBookmark,
		selection,
		drag,
		onedit: edit,
		ontag: inSidePanel ? searchTag : openTag,
		onmenu: bookmarkMenu,
		onreorder: reorderBookmark,
		ontrash: trashBookmarkAndTell,
		onsearch: backToSearch
	});

	/** What to focus once the Move to… dialog has closed (the browser first puts focus back on what opened it). */
	let afterMove: (() => void | Promise<void>) | null = null;

	/**
	 * After a move from the Move to… dialog: open the folder things went into (moved to the top level, folders stay where
	 * the view is), show them in the tree, say where they went, and once the dialog has closed, focus the first of them.
	 * The side panel stays where it is. Undo puts them back as they were in `before`, and goes back to the view they were
	 * moved from unless another has been opened since.
	 */
	function moved(what: SelectionKind, ids: string[], into: string | null, before: Library) {
		if (selection.kind === what) selection.clear();
		const where = into ? folderPath(lib.library, into) : 'the top level';
		const b = what === 'bookmark' ? lib.library.bookmarks.get(ids[0]!) : undefined;
		const one = what === 'folder' ? liveFolder(lib.library, ids[0]!)?.name : b && shownTitle(b);
		const from = { view, chosenFolder, chosenTag, query };
		const goBack = () => {
			if (!into || inSidePanel || view !== 'folder' || chosenFolder !== into || query) return;
			({ view, chosenFolder, chosenTag, query } = from);
		};
		toasts.show(
			{ kind: 'moved', label: `Moved to ${where}`, item: ids.length > 1 || !one ? `${ids.length} ${what === 'folder' ? 'folders' : 'bookmarks'}` : one },
			{ label: 'Undo', run: () => void undoMove(what, ids, into, before, goBack) }
		);
		if (into && !inSidePanel) {
			chooseFolder(into);
			reveal(into);
		}
		if (what === 'folder') {
			if (into) expanded.add(into);
			ids.forEach(reveal);
		}
		afterMove = () => focusMoved(what, ids);
	}

	/** Focuses the first of the folders (in the tree) or bookmarks (in the list) that moved. */
	async function focusMoved(what: SelectionKind, ids: readonly string[]) {
		if (what === 'folder') {
			document.querySelector<HTMLElement>(`[role="tree"] [role="treeitem"][data-id="${ids[0]}"]`)?.focus();
			return;
		}
		const moving = new Set(ids);
		list?.show([...ids]);
		await tick();
		const row = [...document.querySelectorAll<HTMLElement>('li[data-drop-kind="bookmark"]')].find((li) => moving.has(li.dataset.dropId ?? ''));
		if (row) row.querySelector<HTMLElement>('[data-bookmark]')?.focus();
		else void refocus('list', Math.max(moveIndex, 0));
	}
</script>

<svelte:window onkeydown={onWindowKey} onpopstate={() => back.popped()} />

<!-- While the drawer is open, the rest of the app is inert: focus and screen readers stay in the drawer. -->
<div class={['app', columns >= 2 && 'side-by-side', toasts.staying && 'toasting']} bind:clientWidth={width} inert={drawerShown}>
	<h1 class="visually-hidden">Bookmarks</h1>

	{#if lib.phase === 'failed'}
		<div class="message" role="alert">
			<p><strong>Your bookmarks couldn't be opened.</strong></p>
			<p>{lib.failure}</p>
		</div>
	{:else if lib.phase === 'ready'}
		{#if lib.unreadable.length}
			<p class="notice" role="status">
				{lib.unreadable.length}
				{lib.unreadable.length === 1 ? 'saved file' : 'saved files'} couldn't be read and {lib.unreadable.length === 1 ? 'was' : 'were'} left as {lib.unreadable.length === 1 ? 'it is' : 'they are'}.
			</p>
		{/if}
		{#if imagesOffer}
			<div class="offer" role="region" aria-labelledby="images-offer-text">
				<ImageIcon />
				<p id="images-offer-text">Show page images? The extension reads each page you save for its preview image and title. Your browser asks first.</p>
				<button type="button" onclick={allowImages}>Show page images</button>
				<button
					type="button"
					onclick={() => {
						localStorage.setItem(IMAGES_OFFER_KEY, '1');
						imagesOfferDismissed = true;
						toasts.show({ kind: 'info', label: 'Page images stay off', text: 'You can turn them on later in Settings.' });
					}}>Not now</button
				>
			</div>
		{/if}
		{#if platform.beside}
			<div class="tabs" bind:this={tabsEl}>
				<div class="tablist" role="tablist" aria-label="Side panel">
					{#each [{ key: 'save', name: 'Save' }, { key: 'library', name: 'Library' }] as const as t (t.key)}
						<button
							type="button"
							role="tab"
							id="{t.key}-tab"
							class="tab"
							aria-selected={tab === t.key}
							aria-controls="{t.key}-panel"
							tabindex={tab === t.key ? 0 : -1}
							onclick={() => (tab = t.key)}
							onkeydown={(e) => onTabKey(e, ['save', 'library'], (key) => (tab = key))}>{t.name}</button
						>
					{/each}
				</div>
				<div class="tab-end">
					{@render syncAndSettings()}
					{#if platform.openManager}
						<Tip text="Open full library"
							><button type="button" class="icon-button" aria-label="Open full library" onclick={() => platform.openManager?.()}><LibraryIcon /></button></Tip
						>
					{/if}
				</div>
			</div>
			<div class="tab-panel" id="save-panel" role="tabpanel" aria-labelledby="save-tab" hidden={tab !== 'save'}>
				<QuickSave bind:this={quickSave} ontrash={trashBookmarkAndTell} />
			</div>
		{/if}
		<div
			class="panes"
			style:grid-template-columns={gridColumns}
			id={platform.beside ? 'library-panel' : undefined}
			role={platform.beside ? 'tabpanel' : undefined}
			aria-labelledby={platform.beside ? 'library-tab' : undefined}
			hidden={!!platform.beside && tab !== 'library'}
		>
			{#if treeInPane}
				<nav class="pane tree-pane" id="folders-pane" aria-labelledby="folders-heading" inert={sidebarCovered}>
					{@render folders()}
				</nav>
				{#if sidebarCovered}
					<!-- A pointer shortcut for closing, keeping what's chosen; keyboard users have Escape and the close button. -->
					<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
					<div
						class={['pane-cover', inFrame?.kind === 'move' && inFrame.keyboard && 'at-once']}
						style:width="{treeWidth}px"
						onclick={() => closeMove({ keep: true })}
					></div>
				{/if}
				<div class="handle-at" style:left="{treeWidth}px">
					<ResizeHandle
						label="Resize folders"
						controls="folders-pane"
						value={treeWidth}
						min={SIDEBAR.min}
						max={sidebarMax(width)}
						onpreview={(w) => sidebar.preview(w, sidebarMax(width))}
						onchange={(w) => sidebar.setWidth(w, sidebarMax(width))}
						onreset={() => sidebar.reset()}
						onmenu={(at, trigger, keyboard) =>
							menu.open({ label: 'Folders width', items: widthActions(treeWidth, SIDEBAR, sidebarMax(width), (w) => sidebar.setWidth(w, sidebarMax(width))), at, trigger, keyboard })}
					/>
				</div>
			{/if}
			{#if frameBeside}
				<div class="handle-at" style:right="{editWidth}px">
					<ResizeHandle
						label="Resize right pane"
						controls="right-pane"
						edge="start"
						value={editWidth}
						min={EDIT_PANE.min}
						max={editWidthMax}
						onpreview={(w) => editPane.preview(w, editWidthMax)}
						onchange={(w) => editPane.setWidth(w, editWidthMax)}
						onreset={() => editPane.reset()}
						onmenu={(at, trigger, keyboard) =>
							menu.open({ label: 'Right pane width', items: widthActions(editWidth, EDIT_PANE, editWidthMax, (w) => editPane.setWidth(w, editWidthMax)), at, trigger, keyboard })}
					/>
				</div>
			{/if}

			{#if showList}
				<!-- In a narrow window: under the edit panel while it's open, and a swipe right pulls the drawer open. -->
				<section
					class="pane list-pane"
					aria-labelledby="list-heading"
					style:scroll-padding-top="{toolbarHeight}px"
					inert={narrow && showEdit}
					{@attach swipe(() => ({
						direction: 'right',
						width: () => drawerEl?.offsetWidth ?? 0,
						enabled: () => hasDrawer && !drawerShown && !showEdit && !selection.mode && !drag.current && !dialog,
						onmove: (d) => (drawerPull = Math.min(1, Math.max(0, d / (drawerEl?.offsetWidth || 1)))),
						onend: (commit) => {
							drawerPull = null;
							if (commit) void openDrawer();
						}
					}))}
				>
					<div class="toolbar" bind:offsetHeight={toolbarHeight}>
						<!-- Settings has nothing to search or add, so only its heading shows. -->
						{#if !inSettings}
							<div class="toolbar-row">
								{#if hasDrawer}
									{@render foldersButton()}
								{/if}
								<div class="search" role="search">
									<label for="search" class="visually-hidden">{inTags ? 'Find a tag' : 'Search bookmarks'}</label>
									<Search class="search-icon" />
									<input
										id="search"
										type="search"
										bind:this={searchInput}
										bind:value={() => query, setQuery}
										placeholder={inTags ? 'Find a tag  ( / )' : 'Search  ( / )'}
										autocomplete="off"
										aria-keyshortcuts="/"
										aria-describedby={inSidePanel ? 'search-keys' : undefined}
										onfocus={() => (searchFocused = true)}
										onblur={() => (searchFocused = false)}
										oninput={() => {
											if (selection.kind === 'bookmark') selection.clear();
											if (columns === 1 && pane !== 'list') pane = 'list';
										}}
										onkeydown={(e) => {
											if (inSidePanel) onPanelSearchKey(e);
											// With nothing to clear, Escape goes on to the edit pane.
											if (e.key !== 'Escape' || !query) return;
											e.preventDefault();
											setQuery('');
										}}
									/>
								</div>
								<!-- On the Tags page it makes a tag. In the side panel, the Save tab saves the page; adding by address is in the manager. -->
								{#if inSidePanel}
									<p class="visually-hidden" id="search-keys">Enter opens the top result. Down goes to the bookmarks.</p>
								{:else}
									<div class="end">
										{#if inTags}
											{#if narrow}
												<Tip text="New tag"
													><button type="button" class="primary icon-button add" aria-label="New tag" onclick={() => (dialog = { kind: 'new-tag' })}><Plus /></button></Tip
												>
											{:else}
												<button type="button" class="primary add" onclick={() => (dialog = { kind: 'new-tag' })}><Plus />New tag</button>
											{/if}
										{:else}
											{#if narrow}
												<Tip text="Add bookmark"
													><button type="button" class="primary icon-button add" aria-label="Add bookmark" onclick={() => void add()}><Plus /></button></Tip
												>
											{:else}
												<button type="button" class="primary add" aria-label="Add bookmark" onclick={() => void add()}><Plus />Add</button>
											{/if}
										{/if}
									</div>
								{/if}
							</div>
						{/if}
						<div class="toolbar-row head-row">
							{#if inSettings && narrow}
								{@render foldersButton()}
							{/if}
							{#if inTag}
								<button type="button" class="back-to-tags" onclick={backToTags}><ArrowLeft />Tags</button>
							{/if}
							<div class="title">
								{#if placeTabs}
									<div class="tablist place-tabs" role="tablist" aria-label="Bookmarks">
										{#each [{ key: 'all', name: 'All bookmarks', count: 0 }, { key: 'unsorted', name: 'Unsorted', count: unsortedCount }] as const as t (t.key)}
											<button
												type="button"
												role="tab"
												id="{t.key}-tab"
												class="place-tab"
												aria-selected={inAll === (t.key === 'all')}
												aria-controls="place-panel"
												tabindex={inAll === (t.key === 'all') ? 0 : -1}
												onclick={() => openPlace(t.key)}
												onkeydown={(e) => onTabKey(e, ['all', 'unsorted'], openPlace)}
												>{t.name}{#if t.count}<span class="count"><span class="visually-hidden">, </span>{t.count}<span class="visually-hidden"> {t.count === 1 ? 'bookmark' : 'bookmarks'}</span></span>{/if}</button
											>
										{/each}
									</div>
								{:else if inFolder}
									<span class="heading-icon">{#if folderId === UNSORTED_ID}<Inbox />{:else}<FolderMark icon={liveFolder(lib.library, folderId)?.icon ?? null} />{/if}</span>
								{/if}
								<h2 id="list-heading" class={['list-heading', placeTabs && 'visually-hidden']} tabindex="-1" title={heading}>{heading}</h2>
								<!-- Narrow windows leave the heading the room: the count is still announced, but not shown. -->
								{#if inTrash}
									<p class={['count', narrow && 'visually-hidden']} role="status">{trashCount} {trashCount === 1 ? 'item' : 'items'}</p>
								{:else if inTags}
									<p class={['count', narrow && 'visually-hidden']} role="status">
										{tagsFound}
										{tagsFound === 1 ? 'tag' : 'tags'}{query.trim() ? ` ${tagsFound === 1 ? 'matches' : 'match'} "${query.trim()}"` : ''}
									</p>
								{:else if !inSettings}
									<p class={['count', narrow && 'visually-hidden']} role="status">
										{bookmarks.length}
										{bookmarks.length === 1 ? 'bookmark' : 'bookmarks'}{searching ? ` match "${query.trim()}"` : ''}
									</p>
								{/if}
							</div>
							<!-- While bookmarks are chosen, their actions take the place of Sort and Display. -->
							{#if inBookmarks && selection.active('bookmark')}
								<div class="batch-at">
									<SelectionBar
										kind="bookmark"
										count={chosenBookmarks.length}
										onmove={bookmarkBatch.move}
										ontrash={bookmarkBatch.trash}
										onall={() => selection.set('bookmark', pageOrder)}
										onclear={clearSelection}
									/>
								</div>
							{:else if canSort || inBookmarks}
								<div class={['list-options', iconsOnly && 'icons-only']}>
									{#if canSort && iconsOnly}
										<Tip text="Sort: {sortLabel}"
											><button
												type="button"
												class="icon-button"
												aria-haspopup="menu"
												aria-expanded={menu.current?.label === sortMenuLabel}
												aria-label="Sort: {sortLabel}"
												onclick={sortMenu}><ArrowUpDown /></button
											></Tip
										>
									{:else if canSort}
										<button
											type="button"
											class="option-button"
											aria-haspopup="menu"
											aria-expanded={menu.current?.label === sortMenuLabel}
											aria-label="Sort: {sortLabel}"
											onclick={sortMenu}><ArrowUpDown />{sortLabel}<ChevronDown /></button
										>
									{/if}
									{#if inBookmarks && iconsOnly && !inSidePanel}
										<Tip text="Display"
											><button type="button" class="icon-button" aria-haspopup="menu" aria-expanded={menu.current?.label === 'Display'} aria-label="Display" onclick={displayMenu}
												><SlidersHorizontal /></button
											></Tip
										>
									{:else if inBookmarks && !inSidePanel}
										<button type="button" class="option-button" aria-haspopup="menu" aria-expanded={menu.current?.label === 'Display'} onclick={displayMenu}
											><SlidersHorizontal />Display<ChevronDown /></button
										>
									{/if}
								</div>
							{/if}
						</div>
					</div>
					{#if inTags}
						<TagsPage
							library={lib.library}
							{query}
							sort={tagListSort.sort}
							menuFor={menuTag}
							merging={inFrame?.kind === 'merge-tag' ? inFrame.id : null}
							onselect={openTag}
							onmenu={tagMenu}
							ondeleteunused={() => (dialog = { kind: 'delete-unused', count: unusedTags(lib.library).length })}
						/>
					{:else if inTrash}
						<TrashList library={lib.library} sort={trashSort.sort} menuFor={menuTrash} onmenu={trashMenu} />
					{:else if inSettings}
						<SettingsView {sync} {backups} {imagesAllowed} onallowimages={allowImages} onshowfolder={(id) => {
							chooseFolder(id);
							reveal(id);
							expanded.add(id);
						}} />
					{:else}
						<div id="place-panel" role={placeTabs ? 'tabpanel' : undefined} aria-labelledby={placeTabs ? (inAll ? 'all-tab' : 'unsorted-tab') : undefined}>
							<BookmarkList bind:this={list} {...listProps} {bookmarks} view={listView} showFolder={!inFolder} after={groups.length ? folderLists : undefined}>
								{#snippet empty()}
									{#if searching}
										No bookmarks match "{query.trim()}". Search looks at titles, addresses, notes and tags in every folder.
									{:else if inTag}
										{@const name = liveTag(lib.library, chosenTag)?.name ?? ''}
										No bookmarks have the tag “{name}”. Open a bookmark and add “{name}” under Tags.
									{:else if inAll && inSidePanel}
										No bookmarks yet. Use the Save tab to save the page you're reading.
									{:else if inAll}
										No bookmarks yet. Use Add to save a page.
									{:else if inSidePanel}
										Nothing in Unsorted. Pages saved without choosing a folder go here.
									{:else}
										Nothing in this folder yet. Use Add to save a page here.
									{/if}
								{/snippet}
							</BookmarkList>
						</div>
					{/if}
				</section>
			{/if}

			{#if narrow && showEdit && inPane}
				<SlideLayer top={editTop} still={!platform.beside || tab === 'library'} onclose={closeEdit}>
					{#snippet children(close)}
						{@render editPaneView(inPane, close)}
					{/snippet}
				</SlideLayer>
			{:else if showFrame}
				<div class="frame" id="right-pane">
					{#if showEdit && inPane}{@render editPaneView(inPane, closeEdit)}{/if}
					{#if inFrame}{@render framed(inFrame)}{/if}
				</div>
			{/if}
		</div>
	{/if}
</div>

{#snippet folderLists()}
	<FolderGroups {groups} onopen={openGroup}>
		{#snippet list(g)}
			<BookmarkList {...listProps} bookmarks={g.bookmarks} view={`${g.folder.id}:${g.folder.sort}`} />
		{/snippet}
	</FolderGroups>
{/snippet}

{#snippet editPaneView(bookmark: BookmarkRecord, close: () => void)}
	<div class="pane edit-pane" id="edit-panel">
		<EditPanel bind:this={editPanel} {bookmark} onclose={close} ontrash={() => trashBookmarkAndTell(bookmark.id)} oncreated={created} />
	</div>
{/snippet}

{#snippet framed(open: Extract<DialogState, { kind: 'move' | 'merge-tag' }>)}
	{#key open}
		{#if open.kind === 'move'}
			<MoveDialog
				kind={open.what}
				ids={open.ids}
				ondone={(into, ids, before) => {
					moved(open.what, ids, into, before);
					// In the frame nothing slides out: it goes at once.
					if (!narrow) void closeMove();
				}}
				onclose={() => closeMove()}
			/>
		{:else}
			<MergeTagDialog tagId={open.id} onmerged={(into) => tagMerged(open.name, into)} onclose={() => closeTagDialog(open.next)} />
		{/if}
	{/key}
{/snippet}

{#snippet foldersButton()}
	<div class="folders-at"><Tip text="Folders"
		><button
			type="button"
			id="folders-button"
			class="icon-button"
			aria-label="Folders"
			aria-expanded={drawerShown}
			aria-controls="folders-pane"
			onclick={openDrawer}><MenuIcon /></button
		></Tip
	></div>
{/snippet}

{#snippet syncAndSettings()}
	{#if sync}
		<button type="button" class="sync-button" onclick={() => openSettings('sync')}
			><SyncDot badge={sync.badge} /><span class="visually-hidden">, open sync settings</span></button
		>
	{/if}
	{@const name = backups.mark ? `Settings, ${backups.mark}` : 'Settings'}
	<Tip text={name}
		><button
			type="button"
			class={['icon-button', 'settings-button', inSettings && 'current']}
			aria-label={name}
			aria-current={inSettings ? 'page' : undefined}
			onclick={() => openSettings(backups.mark ? 'backups' : undefined)}
			><SettingsIcon />{#if backups.mark}<span class="mark" aria-hidden="true"></span>{/if}</button
		></Tip
	>
{/snippet}

{#snippet folders()}
	<div class="side-top">
		{#if narrow}
			<Tip text="Close folders"
				><button type="button" class="icon-button" aria-label="Close folders" onclick={() => closeDrawer('button')}><X /></button></Tip
			>
		{/if}
		{@render syncAndSettings()}
	</div>
	<div class="places">
		<PlaceEntry icon={BookmarkIcon} name="All bookmarks" count={allCount} noun={['bookmark', 'bookmarks']} current={inAll} onclick={() => openPlace('all')} />
		<PlaceEntry
			icon={Inbox}
			name="Unsorted"
			count={unsortedCount}
			noun={['bookmark', 'bookmarks']}
			current={inFolder && folderId === UNSORTED_ID}
			menuOpen={menuFolder === UNSORTED_ID}
			dropId={UNSORTED_ID}
			onclick={() => openPlace('unsorted')}
			onmenu={(at, trigger, keyboard) => folderMenu(UNSORTED_ID, at, trigger, keyboard)}
		/>
		<PlaceEntry icon={TagIcon} name="Tags" count={tagTotal} noun={['tag', 'tags']} current={inTags || shown === 'tag'} onclick={() => openPlace('tags')} />
		<PlaceEntry
			icon={Trash2}
			name="Trash"
			count={trashCount}
			noun={['item', 'items']}
			current={inTrash}
			menuOpen={trashPlaceMenuOpen}
			onclick={() => openPlace('trash')}
			onmenu={trashPlaceMenu}
		/>
	</div>
	<div class="pane-head">
		<h2 id="folders-heading" class="pane-heading">Folders</h2>
		<div class="pane-actions">
			<Tip text="Sort folders: {SORT_LABELS[folderSort]}"
				><button
					type="button"
					class={['icon-button', folderSort !== 'manual' && 'sorted']}
					aria-label="Sort folders: {SORT_LABELS[folderSort]}"
					aria-haspopup="menu"
					aria-expanded={menu.current?.label === 'Sort folders'}
					onclick={folderSortMenu}><ArrowUpDown /></button
				></Tip
			>
			<Tip text="New folder"
				><button type="button" class="icon-button" aria-label="New folder" onclick={() => (dialog = { kind: 'new-folder', parentId: null })}><Plus /></button></Tip
			>
		</div>
	</div>
	<FolderTree
		library={lib.library}
		selected={shown === 'folder' ? folderId : ''}
		{expanded}
		drawer={narrow}
		searching={query.trim() !== ''}
		{selection}
		{drag}
		menuFor={menuFolder}
		moving={movingOne?.what === 'folder' ? movingOne.id : null}
		onreorder={reorderFolder}
		onselect={chooseFolder}
		onactivate={() => {
			if (!narrow) return;
			pane = 'list';
			closeDrawer('list');
		}}
		onmenu={folderMenu}
	/>
	{#if toasts.staying}<div class="toast-room"></div>{/if}
	{#if selection.active('folder')}
		<div class="float">
			<SelectionBar
				kind="folder"
				count={tickedFolders}
				onmove={folderBatch.move}
				ontrash={folderBatch.trash}
				onall={() => selection.set('folder', folderOptions(lib.library).map((o) => o.id).filter((id) => id !== UNSORTED_ID))}
				onclear={clearSelection}
			/>
		</div>
	{/if}
{/snippet}

{#if hasDrawer && lib.phase === 'ready'}
	<!-- The scrim is a pointer shortcut for closing; keyboard users have Escape and the close button. -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div
		class={['scrim', drawerShown && 'open', drawerPull !== null && 'pulled']}
		style:opacity={drawerPull ?? undefined}
		onclick={() => closeDrawer('button')}
		{@attach swipe(swipeDrawerShut)}
	></div>
	<div
		class={['drawer', drawerShown && 'open', drawerPull !== null && 'pulled']}
		style:translate={drawerPull === null ? undefined : `${(drawerPull - 1) * 100}% 0`}
		bind:this={drawerEl}
		{@attach swipe(swipeDrawerShut)}
		id="folders-pane"
		role="dialog"
		aria-modal="true"
		aria-labelledby="folders-heading"
		tabindex="-1"
		inert={!drawerShown}
		onkeydown={(e) => {
			if (e.key !== 'Escape' || e.defaultPrevented || menu.current) return;
			e.preventDefault();
			closeDrawer('button');
		}}
	>
		{@render folders()}
	</div>
{/if}

{#if dialog?.kind === 'new-folder' || dialog?.kind === 'rename-folder'}
	<FolderDialog
		folderId={dialog.kind === 'rename-folder' ? dialog.id : undefined}
		parentId={dialog.kind === 'new-folder' ? dialog.parentId : null}
		ondone={(id) => {
			chooseFolder(id);
			reveal(id);
		}}
		onclose={() => (dialog = null)}
	/>
{:else if dialog?.kind === 'folder-icon'}
	<FolderIconDialog folderId={dialog.id} onclose={() => (dialog = null)} />
{:else if dialog?.kind === 'delete'}
	{@const del = dialog}
	<ConfirmDialog
		title={del.title}
		message={del.message}
		confirmLabel={del.label}
		danger
		onconfirm={async () => {
			await lib.apply(del.change);
			toasts.show({ kind: 'done', label: 'Deleted for good' });
		}}
		onclose={() => {
			// Read before clearing: `del` follows `dialog`. After a delete the row that opened this is gone, so focus what
			// took its place.
			const index = del.index;
			dialog = null;
			refocusTrash(index);
		}}
	/>
{:else if dialog?.kind === 'new-tag'}
	<TagDialog oncreated={(id) => toasts.show({ kind: 'tag', label: 'Tag made', item: liveTag(lib.library, id)?.name })} onclose={() => (dialog = null)} />
{:else if dialog?.kind === 'rename-tag'}
	{@const renaming = dialog}
	<TagDialog tagId={renaming.id} onmerged={(into) => tagMerged(renaming.name, into)} onclose={() => closeTagDialog(renaming.next)} />
{:else if dialog?.kind === 'delete-unused'}
	<ConfirmDialog
		title="Delete unused tags?"
		message={`${dialog.count} ${dialog.count === 1 ? 'tag is' : 'tags are'} on no bookmarks outside Trash and will be deleted. No bookmarks are deleted.`}
		confirmLabel="Delete unused"
		danger
		onconfirm={deleteUnused}
		onclose={() => {
			dialog = null;
			refocusTags(null);
		}}
	/>
{:else if dialog?.kind === 'delete-tag'}
	{@const del = dialog}
	<ConfirmDialog
		title="Delete tag?"
		message={del.count
			? `“${del.name}” comes off ${del.count} ${del.count === 1 ? 'bookmark' : 'bookmarks'}. The bookmarks stay.`
			: `“${del.name}” is on no bookmarks.`}
		confirmLabel="Delete tag"
		danger
		onconfirm={async () => {
			await lib.apply((l, now) => deleteTag(l, del.id, now));
			toasts.show({ kind: 'trash', label: 'Tag deleted', item: del.name });
		}}
		onclose={() => {
			// Read before clearing: `del` follows `dialog`. After a delete the row that opened this is gone.
			const next = del.next;
			dialog = null;
			refocusTags(next);
		}}
	/>
{:else if narrow && (dialog?.kind === 'move' || dialog?.kind === 'merge-tag')}
	{@render framed(dialog)}
{/if}

{#if menu.current}
	{#key menu.current}
		<Menu {...menu.current} onclose={(returnFocus, ring) => menu.close(returnFocus, ring)} />
	{/key}
{/if}
<Toast {toasts} raised={selection.active('folder')} />
<DragLayer {drag} />
<p class="visually-hidden" role="status">{announcement}</p>

<style>
	.app {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}
	/* Side by side, the window doesn't scroll: each pane does, so the folders stay in view. */
	.side-by-side {
		height: 100dvh;
		min-height: 0;
	}
	.side-by-side .panes {
		min-height: 0;
	}
	/* The panes are the containing blocks of what's inside them (the visually hidden text of every row is positioned),
	   so nothing in a pane reaches past it, and the frame clips anything that still would: only the panes scroll. */
	.side-by-side .panes {
		overflow: hidden;
	}
	.side-by-side .pane {
		position: relative;
		overflow-y: auto;
	}
	.panes {
		flex: 1;
		display: grid;
		position: relative;
	}
	.panes[hidden] {
		display: none;
	}
	/* The side panel's tabs: a slim row with Save and Library at the start, the sync status and Settings at the end.
	   The open tab is in the text colour, underlined in the accent. */
	.tabs {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		padding: 0 var(--space-2) 0 var(--space-3);
		border-bottom: 1px solid var(--line);
		background: var(--surface);
	}
	.tablist {
		display: flex;
		align-self: stretch;
	}
	.tab {
		position: relative;
		border: none;
		border-radius: 0;
		background: none;
		padding: 0 var(--space-3);
		color: var(--text-2);
		font-weight: 600;
	}
	.tab:hover {
		background: none;
		color: var(--text);
	}
	.tab[aria-selected='true'] {
		color: var(--text);
	}
	.tab[aria-selected='true']::after {
		content: '';
		position: absolute;
		inset: auto var(--space-3) -1px;
		height: 2px;
		background: var(--accent);
	}
	.tab:focus-visible {
		outline-offset: -2px;
	}
	.tab-end {
		display: flex;
		align-items: center;
		margin-left: auto;
	}
	.tab-panel {
		flex: 1;
		background: var(--surface);
	}
	/* The resize handle sits on the line between the folders and the list, outside the scrolling pane. */
	.handle-at {
		position: absolute;
		top: 0;
		bottom: 0;
	}
	/* Over the sidebar, but not its resize handle, while bookmarks are being moved. */
	.pane-cover {
		position: absolute;
		inset: 0 auto 0 0;
		background: var(--pane-cover);
		animation: batch-in 150ms var(--ease-out);
	}
	.pane-cover.at-once {
		animation: none;
	}
	.pane {
		min-width: 0;
		border-right: 1px solid var(--line);
	}
	.pane:last-child {
		border-right: none;
	}
	/* The scrollbar's room is kept while the folders fit, so opening them doesn't shift the rows sideways. */
	.tree-pane {
		padding: var(--space-3) var(--space-2);
		scrollbar-gutter: stable;
	}
	/* The gear sits at the end, with the drawer's close button, when there is one, at the start. */
	.side-top :global(.settings-button) {
		margin-left: auto;
	}
	.side-top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin: calc(-1 * var(--space-1)) 0 var(--space-2);
	}
	/* The sync status, as a quiet button with no border, its dot flush with Unsorted and Trash below. */
	.sync-button {
		min-width: 0;
		padding: 0 var(--space-2);
		border: none;
		background: none;
	}
	@media (hover: hover) {
		.sync-button:hover {
			background: var(--surface-2);
		}
		.sync-button:hover :global(.label) {
			color: var(--text);
		}
	}
	.settings-button {
		position: relative;
	}
	/* Backups need attention: an amber dot on the gear's corner, whose words are in the button's name and tooltip. */
	.mark {
		position: absolute;
		top: calc(var(--space-1) / 2);
		right: calc(var(--space-1) / 2);
		width: var(--space-2);
		height: var(--space-2);
		border-radius: 50%;
		background: var(--warn);
	}
	.settings-button.current {
		background: var(--surface-2);
		color: var(--text);
	}
	/* 1px between entries, as in the tree, so an open place next to a hovered one reads as two rows. */
	.places {
		display: flex;
		flex-direction: column;
		gap: 1px;
		padding-bottom: var(--space-2);
		margin-bottom: var(--space-2);
		border-bottom: 1px solid var(--line);
	}
	.pane-heading {
		font-size: var(--step--1);
		font-weight: 600;
		color: var(--text-2);
		margin: 0 var(--space-2);
	}
	.pane-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin-bottom: var(--space-1);
	}
	.pane-actions {
		display: flex;
	}
	/* Tinted while the folders are sorted by name, so the order's source is visible. */
	.pane-actions .sorted {
		color: var(--accent);
	}
	/* The toolbar lays out by the pane's width, as the list's rows do by the list's. */
	.list-pane {
		container: list-pane / inline-size;
		background: var(--surface);
	}
	/* The main pane's toolbar stays at the top as its list scrolls: the pane scrolls side by side, the window when
	   one pane shows at a time. */
	.toolbar {
		position: sticky;
		top: 0;
		z-index: 2;
		background: var(--surface);
		border-bottom: 1px solid var(--line);
	}
	.toolbar-row {
		display: flex;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		padding: var(--space-2) var(--space-4) 0;
	}
	/* Tall enough for a button (Sort and Display, or the chosen bookmarks' actions) beside the heading, with or without one, so
	   the list doesn't move between folders that have one and those that don't. */
	.head-row {
		min-height: calc(var(--target) + var(--space-2) + var(--space-1));
		padding-bottom: var(--space-1);
	}
	.folders-at {
		margin-left: calc(-1 * var(--space-2));
	}
	.title {
		flex: 1 1 auto;
		min-width: 0;
		display: flex;
		align-items: baseline;
		gap: var(--space-3);
	}
	.heading-icon {
		flex: none;
		display: flex;
		align-self: center;
		margin-right: calc(-1 * var(--space-1));
	}
	.list-heading {
		min-width: 0;
		font-size: var(--step-2);
		font-weight: 700;
		/* Tall enough for the descenders, which overflow: hidden would otherwise clip. */
		line-height: 1.4;
		margin: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	/* The side panel's places, in the heading's type. Their underline is in the text's colour, so they read as part of
	   the list under them rather than as more of the accent-lined tabs above. */
	.place-tabs {
		gap: var(--space-4);
	}
	.place-tab {
		display: flex;
		align-items: baseline;
		gap: var(--space-2);
		position: relative;
		border: none;
		border-radius: 0;
		background: none;
		padding: 0;
		color: var(--text-2);
		font-size: var(--step-2);
		font-weight: 700;
		line-height: var(--target);
		white-space: nowrap;
	}
	.place-tab:hover {
		background: none;
		color: var(--text);
	}
	.place-tab[aria-selected='true'] {
		color: var(--text);
	}
	.place-tab[aria-selected='true']::after {
		content: '';
		position: absolute;
		inset: auto 0 0;
		height: 2px;
		background: currentColor;
	}
	.place-tab .count {
		font-weight: 400;
	}
	.count {
		flex: none;
		margin: 0;
		color: var(--text-2);
		font-size: var(--step--1);
		white-space: nowrap;
	}
	.search {
		flex: 0 1 28rem;
		min-width: 0;
		position: relative;
	}
	.search :global(.search-icon) {
		position: absolute;
		left: var(--space-3);
		top: 50%;
		translate: 0 -50%;
		color: var(--text-2);
		pointer-events: none;
	}
	.search input {
		padding-left: calc(var(--space-3) + var(--icon) + var(--space-2));
	}
	.end {
		display: flex;
		gap: var(--space-2);
		margin-left: auto;
	}
	/* A narrow pane (phones, the side panel, a squeezed list): the search takes the first row's room, and the sides
	   come in to match the list's rows. */
	@container list-pane (max-width: 679px) {
		.toolbar-row {
			padding-inline: var(--space-3);
		}
		.search {
			flex: 1 1 auto;
		}
	}
	/* Sort and Display. */
	.list-options {
		flex: none;
		display: flex;
	}
	.option-button {
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		padding-inline: var(--space-2);
		border-color: transparent;
		background: transparent;
		color: var(--text-2);
		font-size: var(--step--1);
	}
	/* "← Tags" before a tag's heading: quiet like Sort, its arrow flush with the toolbar's edge. */
	.back-to-tags {
		flex: none;
		display: inline-flex;
		align-items: center;
		gap: var(--space-1);
		margin-left: calc(-1 * var(--space-2));
		padding-inline: var(--space-2);
		border-color: transparent;
		background: transparent;
		color: var(--text-2);
		font-size: var(--step--1);
	}
	/* Icon-only, in a narrow pane, they end flush with the toolbar's edge, as ☰ starts flush with the other. */
	.icons-only {
		margin-right: calc(-1 * var(--space-2));
	}
	.option-button :global(svg:last-child) {
		width: 0.875rem;
		height: 0.875rem;
	}
	/* The chosen bookmarks' actions, in the place of Sort and Display. The icon buttons end flush with the toolbar's edge, and the
	   swap fades in so it's noticed. */
	.batch-at {
		flex: none;
		margin-right: calc(-1 * var(--space-2));
		animation: batch-in 150ms var(--ease-out);
	}
	.batch-at :global(.chosen) {
		margin-right: var(--space-2);
	}
	/* While choosing, "3 chosen" stands in for the list's count, leaving the heading the room. */
	.head-row:has(.batch-at) .count {
		display: none;
	}
	@keyframes batch-in {
		from {
			opacity: 0;
		}
	}
	/* The panes and the drawer are columns, so the batch panel can sit at the bottom of a short list. */
	.tree-pane,
	.list-pane,
	.drawer {
		display: flex;
		flex-direction: column;
	}
	/* Batch actions float at the bottom of the pane the choice is in, over the rows. Sticky, it only adds room after
	   the last row, so showing it moves nothing above. */
	.float {
		position: sticky;
		bottom: var(--space-4);
		z-index: 3;
		align-self: center;
		width: max-content;
		max-width: calc(100% - 2 * var(--space-2));
		margin: auto 0 var(--space-4);
		padding: var(--space-1) var(--space-1) var(--space-1) var(--space-3);
		border-radius: var(--radius-float);
		background: var(--surface);
		box-shadow: var(--shadow-float);
		/* Fades up as it appears, so the change at the bottom of the pane is noticed. */
		animation: float-in 250ms var(--ease-out);
	}
	@keyframes float-in {
		from {
			opacity: 0;
			translate: 0 var(--space-6);
		}
	}
	.float :global(.chosen) {
		margin-right: var(--space-3);
	}
	.edit-pane {
		background: var(--surface);
	}
	/* The right-hand frame: the edit pane, with whatever is opened over it covering it exactly. */
	.frame {
		position: relative;
		display: grid;
		grid-template: minmax(0, 1fr) / minmax(0, 1fr);
		min-width: 0;
		min-height: 0;
		overflow: clip;
		background: var(--surface);
	}
	/* Covered, the edit pane keeps its place and its scrolling but can't be seen, used or read out. It lets go of a
	   chooser opened from its own fields, which is placed against the frame and doesn't scroll with it. */
	.side-by-side .frame:has(:global(dialog.in-frame[open])) .edit-pane {
		position: static;
		visibility: hidden;
	}
	.frame :global(dialog.in-frame) {
		visibility: visible;
	}
	/* While a toast stays up, each pane has room after its last row to scroll it clear: the toast's height (three lines
	   of text at most, and its padding), with the gap below it and one above. */
	.toast-room {
		flex: none;
		height: calc(4.5 * var(--step-0) + 2 * var(--space-2) + 2 * var(--space-4));
	}
	.toasting .list-pane,
	.toasting .edit-pane,
	.toasting .frame :global(dialog.in-frame) {
		padding-bottom: calc(4.5 * var(--step-0) + 2 * var(--space-2) + 2 * var(--space-4));
	}
	.message,
	.notice {
		padding: var(--space-4);
		margin: 0;
	}
	.notice {
		border-bottom: 1px solid var(--line);
		color: var(--text-2);
	}
	.offer {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: var(--space-2) var(--space-3);
		padding: var(--space-2) var(--space-4);
		border-bottom: 1px solid var(--line);
		background: var(--surface);
	}
	.offer > :global(svg) {
		flex: none;
		color: var(--text-2);
	}
	.offer p {
		flex: 1 1 20rem;
		margin: 0;
	}
	/* The folders drawer in narrow windows: it slides in from the left over a dimmed page. */
	.drawer {
		position: fixed;
		inset: 0 auto 0 0;
		z-index: 5;
		width: min(20rem, 85vw);
		overflow-y: auto;
		overscroll-behavior: contain;
		scrollbar-gutter: stable;
		padding: var(--space-3) var(--space-2);
		background: var(--bg);
		box-shadow: var(--shadow-float);
		translate: -100% 0;
		visibility: hidden;
		transition:
			translate 300ms var(--ease-drawer),
			visibility 0s 300ms;
	}
	.drawer.open {
		translate: 0 0;
		visibility: visible;
		transition:
			translate 300ms var(--ease-drawer),
			visibility 0s;
	}
	.scrim {
		position: fixed;
		inset: 0;
		z-index: 4;
		background: var(--scrim);
		opacity: 0;
		pointer-events: none;
		transition: opacity 300ms var(--ease-drawer);
	}
	.scrim.open {
		opacity: 1;
		pointer-events: auto;
	}
	/* While a finger moves the drawer, it and the scrim follow it at once; let go, they ease the rest of the way. */
	.drawer.pulled {
		visibility: visible;
		transition: none;
	}
	.scrim.pulled {
		transition: none;
	}
	@media (prefers-reduced-motion: reduce) {
		.drawer,
		.drawer.open {
			translate: 0 0;
			opacity: 0;
			transition:
				opacity 200ms ease,
				visibility 0s 200ms;
		}
		.drawer.open {
			opacity: 1;
			transition:
				opacity 200ms ease,
				visibility 0s;
		}
		.drawer.pulled {
			opacity: 1;
			transition: none;
		}
	}
</style>
