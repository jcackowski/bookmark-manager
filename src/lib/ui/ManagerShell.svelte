<script lang="ts">
	import '@fontsource-variable/atkinson-hyperlegible-next';
	import '@fontsource-variable/literata';
	import MenuIcon from '@lucide/svelte/icons/menu';
	import PanelLeftClose from '@lucide/svelte/icons/panel-left-close';
	import PanelLeftOpen from '@lucide/svelte/icons/panel-left-open';
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import Search from '@lucide/svelte/icons/search';
	import '#lib/styles/tokens.css';
	import '#lib/styles/global.css';
	import { onMount, tick } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import {
		bookmarkInTrash,
		bookmarksIn,
		folderOptions,
		folderPath,
		liveFolder,
		restoreBookmark,
		restoreBookmarks,
		restoreFolder,
		restoreFolders,
		setSort,
		topmostFolders,
		trashBookmark,
		trashBookmarks,
		trashFolder,
		trashFolders,
		type Change,
		type Library
	} from '#lib/core/library.ts';
	import { search } from '#lib/core/search.ts';
	import { shownTitle, UNSORTED_ID, type BookmarkRecord, type Sort } from '#lib/core/types.ts';
	import { getPlatform } from '#lib/platform.ts';
	import { batchActions, bookmarkActions, folderActions, widthActions, type BatchHandlers, type BookmarkHandlers, type FolderHandlers } from '#lib/ui/actions.ts';
	import AddBookmarkDialog from '#lib/ui/AddBookmarkDialog.svelte';
	import BookmarkList from '#lib/ui/BookmarkList.svelte';
	import EditPanel from '#lib/ui/EditPanel.svelte';
	import FolderDialog from '#lib/ui/FolderDialog.svelte';
	import FolderTree from '#lib/ui/FolderTree.svelte';
	import { LibraryState, setLibrary } from '#lib/ui/library.svelte.ts';
	import Menu from '#lib/ui/Menu.svelte';
	import { MenuState, setMenu } from '#lib/ui/menu.svelte.ts';
	import MoveDialog from '#lib/ui/MoveDialog.svelte';
	import type { Anchor } from '#lib/ui/place.ts';
	import QuickSave from '#lib/ui/QuickSave.svelte';
	import SelectionBar from '#lib/ui/SelectionBar.svelte';
	import { SelectionState, type SelectionKind } from '#lib/ui/selection.svelte.ts';
	import ResizeHandle from '#lib/ui/ResizeHandle.svelte';
	import { fitWidth, maxWidth, SIDEBAR_MIN, SidebarState } from '#lib/ui/sidebar.svelte.ts';
	import SyncPanel from '#lib/ui/SyncPanel.svelte';
	import { SyncState, setSync } from '#lib/ui/sync.svelte.ts';
	import Toast from '#lib/ui/Toast.svelte';
	import { setToast, ToastState } from '#lib/ui/toast.svelte.ts';
	import TransferDialog from '#lib/ui/TransferDialog.svelte';

	/**
	 * The app: folders, the bookmarks in the chosen folder (or matching a search), and the edit panel. Wide windows
	 * show all three side by side, medium ones two (the edit panel takes the list's place unless the folders are
	 * hidden), and narrow ones (the side panel, phones) one at a time, with the folders in a drawer. The folder
	 * sidebar can be resized and hidden; both choices stay on the device.
	 */
	const platform = getPlatform();
	const lib = setLibrary(new LibraryState(platform));
	const sync = setSync(platform.sync ? new SyncState(lib, platform.sync) : null);
	const menu = setMenu(new MenuState());
	const toasts = setToast(new ToastState());
	const sidebar = new SidebarState();
	const selection = new SelectionState();

	type Pane = 'list' | 'edit';
	type DialogState =
		| { kind: 'add' }
		| { kind: 'new-folder'; parentId: string | null }
		| { kind: 'rename-folder'; id: string }
		| { kind: 'move'; what: SelectionKind; ids: string[] }
		| { kind: 'transfer' }
		| null;

	let width = $state(0);
	let chosenFolder = $state(UNSORTED_ID);
	let editing = $state<string | null>(null);
	let query = $state('');
	let pane = $state<Pane>('list');
	let drawerOpen = $state(false);
	let dialog = $state<DialogState>(null);
	let searchInput: HTMLInputElement | undefined = $state();
	/** The folders open in the tree. */
	const expanded = new SvelteSet<string>();

	const columns = $derived(width >= 1000 ? 3 : width >= 680 ? 2 : 1);
	/** The chosen folder, or Unsorted once it is deleted (here or in another page). */
	const folderId = $derived(liveFolder(lib.library, chosenFolder) ? chosenFolder : UNSORTED_ID);
	const searching = $derived(query.trim() !== '');
	const bookmarks = $derived(searching ? search(lib.library, query) : bookmarksIn(lib.library, folderId));
	/** The bookmark in the edit panel, until it is deleted or moved to Trash. */
	const edited = $derived.by(() => {
		const b = editing ? lib.library.bookmarks.get(editing) : undefined;
		return b && !b.deleted && !bookmarkInTrash(lib.library, b) ? b : undefined;
	});
	/** Which folder or bookmark has its menu open, from the trigger's place in the tree or list. */
	const menuFolder = $derived(menu.current?.trigger.closest<HTMLElement>('[role="treeitem"]')?.dataset.id ?? null);
	const menuBookmark = $derived(menu.current?.trigger.dataset.bookmark ?? null);
	/** The chosen bookmarks still in the list, in its order, and the chosen folders that can still move. */
	const chosenBookmarks = $derived(selection.kind === 'bookmark' ? bookmarks.filter((b) => selection.ids.has(b.id)).map((b) => b.id) : []);
	const chosenFolders = $derived(selection.kind === 'folder' ? topmostFolders(lib.library, selection.ids) : []);
	/** How many folders are ticked: what the bar shows, though a batch acts only on the topmost (the rest go along). */
	const tickedFolders = $derived(selection.kind === 'folder' ? [...selection.ids].filter((id) => id !== UNSORTED_ID && liveFolder(lib.library, id)).length : 0);

	const narrow = $derived(columns === 1);
	/** The folders as a pane beside the list; narrow windows have the drawer instead. */
	const treeInPane = $derived(!narrow && !sidebar.hidden);
	const drawerShown = $derived(narrow && drawerOpen);
	const showList = $derived(columns === 3 || (columns === 2 && (!edited || sidebar.hidden)) || (narrow && (pane === 'list' || !edited)));
	const showEdit = $derived(!!edited && (!narrow || pane === 'edit'));
	/** The sidebar's width, fitted to this window. */
	const treeWidth = $derived(fitWidth(sidebar.width, width));
	/** The panes in view side by side: wide windows show the edit pane only while a bookmark is being edited. */
	const gridColumns = $derived(
		[treeInPane && `${treeWidth}px`, showList && (showEdit ? 'minmax(0, 1.4fr)' : 'minmax(0, 1fr)'), showEdit && (showList ? 'minmax(20rem, 1fr)' : 'minmax(0, 1fr)')]
			.filter(Boolean)
			.join(' ')
	);

	onMount(() => {
		let stop = () => {};
		let stopSync = () => {};
		lib.open().then(async (s) => {
			stop = s;
			if (sync && lib.phase === 'ready') stopSync = await sync.start();
		});
		return () => {
			stop();
			stopSync();
		};
	});

	/** Opens the folders around `id`, so a folder chosen elsewhere (a new folder, a move) can be seen. */
	function reveal(id: string) {
		let f = lib.library.folders.get(id);
		while (f?.parentId) {
			expanded.add(f.parentId);
			f = lib.library.folders.get(f.parentId);
		}
	}

	function chooseFolder(id: string) {
		if (id !== chosenFolder && selection.kind === 'bookmark') selection.clear();
		chosenFolder = id;
		query = '';
	}

	async function edit(id: string) {
		editing = id;
		pane = 'edit';
		await tick();
		document.getElementById('edit-panel')?.querySelector<HTMLElement>('input')?.focus();
	}

	async function closeEdit() {
		const id = editing;
		editing = null;
		pane = 'list';
		await tick();
		document.querySelector<HTMLElement>(`[data-bookmark="${id}"]`)?.focus();
	}

	/** The bar's folders button: opens the drawer in a narrow window, else shows or hides the sidebar. */
	async function toggleFolders() {
		if (!narrow) {
			sidebar.toggle();
			return;
		}
		drawerOpen = true;
		await tick();
		document.querySelector<HTMLElement>('#folders-pane [role="tree"] [tabindex="0"]')?.focus();
	}

	/** Closes the drawer, with focus on the list's heading (after choosing a folder) or back on the folders button. */
	async function closeDrawer(focus: 'list' | 'button') {
		drawerOpen = false;
		await tick();
		document.getElementById(focus === 'list' ? 'list-heading' : 'folders-button')?.focus();
	}

	function onWindowKey(e: KeyboardEvent) {
		const t = e.target as HTMLElement;
		if (e.key !== '/' || dialog || t.closest('input, textarea, select, [contenteditable]')) return;
		e.preventDefault();
		searchInput?.focus();
	}

	/** Applies a change, showing its error as a toast instead of throwing. Resolves to whether it worked. */
	async function attempt(edit: (l: Library, now: string) => Change): Promise<boolean> {
		try {
			await lib.apply(edit);
			return true;
		} catch (e) {
			toasts.show((e as Error).message);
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
		(buttons[Math.min(index, buttons.length - 1)] ?? document.getElementById('list-heading'))?.focus();
	}

	const folderHandlers: FolderHandlers = {
		newFolder: (parentId) => (dialog = { kind: 'new-folder', parentId }),
		rename: (id) => (dialog = { kind: 'rename-folder', id }),
		move: (id) => (dialog = { kind: 'move', what: 'folder', ids: [id] }),
		select: (id) => selection.start('folder', id),
		sort: (id: string, sort: Sort) => void attempt((l, now) => setSort(l, id, sort, now)),
		trash: async (id) => {
			const name = liveFolder(lib.library, id)?.name ?? '';
			if (!(await attempt((l, now) => trashFolder(l, id, now)))) return;
			toasts.show(`Moved "${name}" to Trash.`, { label: 'Undo', run: () => void attempt((l, now) => restoreFolder(l, id, now)) });
			refocus('tree');
		}
	};

	async function trashBookmarkAndTell(id: string) {
		const b = lib.library.bookmarks.get(id);
		if (!b) return;
		const index = bookmarks.findIndex((x) => x.id === id);
		if (!(await attempt((l, now) => trashBookmark(l, id, now)))) return;
		toasts.show(`Moved "${shownTitle(b)}" to Trash.`, { label: 'Undo', run: () => void attempt((l, now) => restoreBookmark(l, id, now)) });
		refocus('list', Math.max(index, 0));
	}

	const bookmarkHandlers: BookmarkHandlers = {
		open: (b: BookmarkRecord) => window.open(b.url, '_blank', 'noopener,noreferrer'),
		copyLink: (b: BookmarkRecord) =>
			navigator.clipboard.writeText(b.url).then(
				() => toasts.show('Link copied.'),
				() => toasts.show("The link couldn't be copied. Open the bookmark to copy its address.")
			),
		edit,
		move: (id) => (dialog = { kind: 'move', what: 'bookmark', ids: [id] }),
		select: (id) => selection.start('bookmark', id),
		trash: trashBookmarkAndTell
	};

	/** The batch actions for the chosen folders or bookmarks, from the selection bar or a chosen item's menu. */
	function batch(kind: SelectionKind): BatchHandlers {
		const ids = () => (kind === 'folder' ? chosenFolders : chosenBookmarks);
		const noun = (n: number) => `${n} ${kind === 'folder' ? (n === 1 ? 'folder' : 'folders') : n === 1 ? 'bookmark' : 'bookmarks'}`;
		return {
			move: () => (dialog = { kind: 'move', what: kind, ids: ids() }),
			clear: () => selection.clear(),
			trash: async () => {
				const chosen = ids();
				const index = kind === 'bookmark' ? bookmarks.findIndex((b) => b.id === chosen[0]) : 0;
				const trash = kind === 'folder' ? trashFolders : trashBookmarks;
				const restore = kind === 'folder' ? restoreFolders : restoreBookmarks;
				if (!chosen.length || !(await attempt((l, now) => trash(l, chosen, now)))) return;
				selection.clear();
				toasts.show(`Moved ${noun(chosen.length)} to Trash.`, { label: 'Undo', run: () => void attempt((l, now) => restore(l, chosen, now)) });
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
		} else menu.open({ label: `Actions for ${f.name}`, items: folderActions(f, folderHandlers), at, trigger, keyboard });
	}

	function bookmarkMenu(id: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) {
		const b = lib.library.bookmarks.get(id);
		if (!b) return;
		if (selection.has('bookmark', id) && chosenBookmarks.length > 1) {
			menu.open({ label: `Actions for ${chosenBookmarks.length} bookmarks`, items: batchActions(chosenBookmarks.length, 'bookmark', bookmarkBatch), at, trigger, keyboard });
		} else menu.open({ label: `Actions for ${shownTitle(b)}`, items: bookmarkActions(b, bookmarkHandlers), at, trigger, keyboard });
	}

	/** After a move from the dialog: open the folders around where things went, and say where. */
	function moved(what: SelectionKind, ids: string[], into: string | null) {
		if (what === 'folder') ids.forEach(reveal);
		else if (into) reveal(into);
		if (selection.kind === what) selection.clear();
		if (ids.length > 1) {
			toasts.show(`Moved ${ids.length} ${what === 'folder' ? 'folders' : 'bookmarks'} to ${into ? folderPath(lib.library, into) : 'the top level'}.`);
		}
	}
</script>

<svelte:window onkeydown={onWindowKey} />

<!-- While the drawer is open, the rest of the app is inert: focus and screen readers stay in the drawer. -->
<div class={['app', columns >= 2 && 'side-by-side']} bind:clientWidth={width} inert={drawerShown}>
	<header class="bar">
		<button
			type="button"
			id="folders-button"
			class="icon-button folders-button"
			aria-label="Folders"
			aria-expanded={narrow ? drawerShown : treeInPane}
			aria-controls="folders-pane"
			title={narrow ? 'Folders' : sidebar.hidden ? 'Show folders' : 'Hide folders'}
			onclick={toggleFolders}
			>{#if narrow}<MenuIcon />{:else if sidebar.hidden}<PanelLeftOpen />{:else}<PanelLeftClose />{/if}</button
		>
		<h1 class="app-name">Bookmarks</h1>
		<div class="search" role="search">
			<label for="search" class="visually-hidden">Search bookmarks</label>
			<Search class="search-icon" />
			<input
				id="search"
				type="search"
				bind:this={searchInput}
				bind:value={query}
				placeholder="Search all bookmarks  ( / )"
				autocomplete="off"
				oninput={() => {
					if (selection.kind === 'bookmark') selection.clear();
					if (columns === 1 && pane !== 'list') pane = 'list';
				}}
				onkeydown={(e) => e.key === 'Escape' && (query = '')}
				disabled={lib.phase !== 'ready'}
			/>
		</div>
		<div class="bar-actions">
			{#if platform.openManager}
				<button type="button" onclick={platform.openManager}>Open manager</button>
			{/if}
			<!-- Beside a page (the side panel), This page saves it; adding by address is in the manager. -->
			{#if !platform.beside}
				<button type="button" class="primary" onclick={() => (dialog = { kind: 'add' })} disabled={lib.phase !== 'ready'}><Plus /><span class="add-label">Add bookmark</span></button>
			{/if}
		</div>
	</header>

	{#if lib.phase === 'loading'}
		<p class="message" role="status">Opening your bookmarks…</p>
	{:else if lib.phase === 'failed'}
		<div class="message" role="alert">
			<p><strong>Your bookmarks couldn't be opened.</strong></p>
			<p>{lib.failure}</p>
		</div>
	{:else}
		{#if lib.unreadable.length}
			<p class="notice" role="status">
				{lib.unreadable.length}
				{lib.unreadable.length === 1 ? 'saved file' : 'saved files'} couldn't be read and {lib.unreadable.length === 1 ? 'was' : 'were'} left as {lib.unreadable.length === 1 ? 'it is' : 'they are'}.
			</p>
		{/if}
		{#if platform.beside}
			<QuickSave onedit={edit} />
		{/if}
		<div class="panes" style:grid-template-columns={gridColumns}>
			{#if treeInPane}
				<nav class="pane tree-pane" id="folders-pane" aria-labelledby="folders-heading">
					{@render folders()}
				</nav>
				<div class="handle-at" style:left="{treeWidth}px">
					<ResizeHandle
						label="Resize folders"
						controls="folders-pane"
						value={treeWidth}
						min={SIDEBAR_MIN}
						max={maxWidth(width)}
						onpreview={(w) => sidebar.preview(w, width)}
						onchange={(w) => sidebar.setWidth(w, width)}
						onreset={() => sidebar.reset()}
						onmenu={(at, trigger, keyboard) => menu.open({ label: 'Folders width', items: widthActions(treeWidth, width, (w) => sidebar.setWidth(w, width)), at, trigger, keyboard })}
					/>
				</div>
			{/if}

			{#if showList}
				<section class="pane list-pane" aria-labelledby="list-heading">
					<div class="list-head">
						<h2 id="list-heading" class="list-heading" tabindex="-1">{searching ? 'Search results' : folderPath(lib.library, folderId)}</h2>
						<p class="count" role="status">
							{bookmarks.length}
							{bookmarks.length === 1 ? 'bookmark' : 'bookmarks'}{searching ? ` match "${query.trim()}"` : ''}
						</p>
						{#if selection.active('bookmark')}
							<div class="selection">
								<SelectionBar
									kind="bookmark"
									count={chosenBookmarks.length}
									onmove={bookmarkBatch.move}
									ontrash={bookmarkBatch.trash}
									onall={() => selection.set('bookmark', bookmarks.map((b) => b.id))}
									ondone={() => selection.clear()}
								/>
							</div>
						{/if}
					</div>
					<BookmarkList library={lib.library} {bookmarks} selected={edited?.id ?? null} showFolder={searching} menuFor={menuBookmark} {selection} onedit={edit} onmenu={bookmarkMenu}>
						{#snippet empty()}
							{#if searching}
								No bookmarks match "{query.trim()}". Search looks at titles, addresses and descriptions in every folder.
							{:else if platform.beside}
								Nothing in this folder yet. Use Save page above to save the page you're reading.
							{:else}
								Nothing in this folder yet. Use Add bookmark to save a page here.
							{/if}
						{/snippet}
					</BookmarkList>
				</section>
			{/if}

			{#if showEdit && edited}
				<div class="pane edit-pane" id="edit-panel">
					<EditPanel bookmark={edited} onclose={closeEdit} ontrash={() => trashBookmarkAndTell(edited.id)} />
				</div>
			{/if}
		</div>
	{/if}
</div>

{#snippet folders()}
	<div class="pane-head">
		<h2 id="folders-heading" class="pane-heading">Folders</h2>
		<div class="pane-head-actions">
			<button type="button" class="icon-button" aria-label="New folder" title="New folder" onclick={() => (dialog = { kind: 'new-folder', parentId: null })}><Plus /></button>
			{#if narrow}
				<button type="button" class="icon-button" aria-label="Close folders" title="Close folders" onclick={() => closeDrawer('button')}><X /></button>
			{/if}
		</div>
	</div>
	{#if selection.active('folder')}
		<div class="selection tree-selection">
			<SelectionBar
				kind="folder"
				count={tickedFolders}
				onmove={folderBatch.move}
				ontrash={folderBatch.trash}
				onall={() => selection.set('folder', folderOptions(lib.library).map((o) => o.id).filter((id) => id !== UNSORTED_ID))}
				ondone={() => selection.clear()}
			/>
		</div>
	{/if}
	<FolderTree
		library={lib.library}
		selected={folderId}
		{expanded}
		{selection}
		menuFor={menuFolder}
		onselect={chooseFolder}
		onactivate={() => {
			if (!narrow) return;
			pane = 'list';
			closeDrawer('list');
		}}
		onmenu={folderMenu}
	/>
	{#if !platform.beside}
		<div class="library-actions">
			<button type="button" onclick={() => (dialog = { kind: 'transfer' })}>Import and export</button>
		</div>
		{#if sync}
			<SyncPanel {sync} />
		{/if}
	{/if}
{/snippet}

{#if narrow && lib.phase === 'ready'}
	<!-- The scrim is a pointer shortcut for closing; keyboard users have Escape and the close button. -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
	<div class={['scrim', drawerShown && 'open']} onclick={() => closeDrawer('button')}></div>
	<div
		class={['drawer', drawerShown && 'open']}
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

{#if dialog?.kind === 'add'}
	<AddBookmarkDialog
		folderId={folderId}
		ondone={(id) => {
			query = '';
			const b = lib.library.bookmarks.get(id);
			if (b) chosenFolder = b.folderId;
		}}
		onclose={() => (dialog = null)}
	/>
{:else if dialog?.kind === 'new-folder' || dialog?.kind === 'rename-folder'}
	<FolderDialog
		folderId={dialog.kind === 'rename-folder' ? dialog.id : undefined}
		parentId={dialog.kind === 'new-folder' ? dialog.parentId : null}
		ondone={(id) => {
			chooseFolder(id);
			reveal(id);
		}}
		onclose={() => (dialog = null)}
	/>
{:else if dialog?.kind === 'transfer'}
	<TransferDialog
		onimported={(id) => {
			if (!id) return;
			chooseFolder(id);
			expanded.add(id);
		}}
		onclose={() => (dialog = null)}
	/>
{:else if dialog?.kind === 'move'}
	{@const moving = dialog}
	<MoveDialog
		kind={moving.what}
		ids={moving.ids}
		ondone={(into) => moved(moving.what, moving.ids, into)}
		onclose={() => (dialog = null)}
	/>
{/if}

{#if menu.current}
	{#key menu.current}
		<Menu {...menu.current} onclose={(returnFocus, ring) => menu.close(returnFocus, ring)} />
	{/key}
{/if}
<Toast {toasts} />

<style>
	.app {
		min-height: 100vh;
		display: flex;
		flex-direction: column;
	}
	/* Side by side, the window doesn't scroll: each pane does, under the bar, so the folders stay in view. */
	.side-by-side {
		height: 100dvh;
		min-height: 0;
	}
	.side-by-side .panes {
		min-height: 0;
	}
	.side-by-side .pane {
		overflow-y: auto;
	}
	.bar {
		display: grid;
		grid-template-columns: auto auto minmax(0, 36rem) auto;
		grid-template-areas: 'folders name search add';
		justify-content: start;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		padding: var(--space-2) var(--space-4);
		border-bottom: 1px solid var(--line);
		background: var(--surface);
	}
	.folders-button {
		grid-area: folders;
		margin-left: calc(-1 * var(--space-2));
	}
	.app-name {
		grid-area: name;
		font-family: var(--font-read);
		font-size: var(--step-2);
		font-weight: 600;
		margin: 0;
	}
	.search {
		grid-area: search;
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
	.bar-actions {
		grid-area: add;
		display: flex;
		gap: var(--space-2);
	}
	/* The smallest phones have no room for the label beside the folders button and the name: "+" alone shows, and
	   the label stays as the button's accessible name. */
	@media (max-width: 359px) {
		.add-label {
			position: absolute;
			width: 1px;
			height: 1px;
			overflow: hidden;
			clip-path: inset(50%);
			white-space: nowrap;
		}
	}
	/* Narrow (the side panel, phones): the name and Add bookmark on one row, search across the next. */
	@media (max-width: 679px) {
		.bar {
			grid-template-columns: auto 1fr auto;
			grid-template-areas: 'folders name add' 'search search search';
			justify-content: stretch;
		}
	}
	.panes {
		flex: 1;
		display: grid;
		position: relative;
	}
	/* The resize handle sits on the line between the folders and the list, outside the scrolling pane. */
	.handle-at {
		position: absolute;
		top: 0;
		bottom: 0;
	}
	.pane {
		min-width: 0;
		border-right: 1px solid var(--line);
	}
	.pane:last-child {
		border-right: none;
	}
	.tree-pane {
		padding: var(--space-3) var(--space-2);
	}
	.pane-heading {
		font-size: var(--step--1);
		font-weight: 600;
		color: var(--text-2);
		margin: 0 var(--space-2) var(--space-2);
	}
	.pane-head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		margin: calc(-1 * var(--space-1)) 0 var(--space-1);
	}
	.pane-head .pane-heading {
		margin-bottom: 0;
	}
	.pane-head-actions {
		display: flex;
	}
	.library-actions {
		padding: var(--space-3) var(--space-2) 0;
		margin-top: var(--space-2);
		border-top: 1px solid var(--line);
	}
	.list-pane {
		background: var(--surface);
	}
	.list-head {
		display: flex;
		flex-wrap: wrap;
		align-items: baseline;
		gap: var(--space-1) var(--space-3);
		padding: var(--space-3) var(--space-4);
		border-bottom: 1px solid var(--line);
	}
	.list-heading {
		font-family: var(--font-read);
		font-size: var(--step-2);
		font-weight: 600;
		line-height: 1.2;
		margin: 0;
		overflow-wrap: anywhere;
	}
	.count {
		margin: 0;
		color: var(--text-2);
		font-size: var(--step--1);
	}
	.selection {
		flex-basis: 100%;
	}
	.tree-selection {
		margin: 0 0 var(--space-1);
		padding: 0 0 var(--space-1) var(--space-2);
		border-bottom: 1px solid var(--line);
	}
	.edit-pane {
		background: var(--surface);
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
	/* The folders drawer in narrow windows: it slides in from the left over a dimmed page. */
	.drawer {
		position: fixed;
		inset: 0 auto 0 0;
		z-index: 5;
		width: min(20rem, 85vw);
		overflow-y: auto;
		overscroll-behavior: contain;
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
	}
</style>
