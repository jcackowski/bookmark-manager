<script lang="ts">
	import '@fontsource-variable/atkinson-hyperlegible-next';
	import '@fontsource-variable/literata';
	import Plus from '@lucide/svelte/icons/plus';
	import Search from '@lucide/svelte/icons/search';
	import '#lib/styles/tokens.css';
	import '#lib/styles/global.css';
	import { onMount, tick } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { bookmarkInTrash, bookmarksIn, folderPath, liveFolder, restoreBookmark, restoreFolder, setSort, trashBookmark, trashFolder, type Change, type Library } from '#lib/core/library.ts';
	import { search } from '#lib/core/search.ts';
	import { shownTitle, UNSORTED_ID, type BookmarkRecord, type Sort } from '#lib/core/types.ts';
	import { getPlatform } from '#lib/platform.ts';
	import { bookmarkActions, folderActions, type BookmarkHandlers, type FolderHandlers } from '#lib/ui/actions.ts';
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
	import SyncPanel from '#lib/ui/SyncPanel.svelte';
	import { SyncState, setSync } from '#lib/ui/sync.svelte.ts';
	import Toast from '#lib/ui/Toast.svelte';
	import { setToast, ToastState } from '#lib/ui/toast.svelte.ts';
	import TransferDialog from '#lib/ui/TransferDialog.svelte';

	/**
	 * The app: folders, the bookmarks in the chosen folder (or matching a search), and the edit panel. Wide windows
	 * show all three side by side, medium ones two (the edit panel takes the list's place), and narrow ones (the side
	 * panel, phones) one at a time.
	 */
	const platform = getPlatform();
	const lib = setLibrary(new LibraryState(platform));
	const sync = setSync(platform.sync ? new SyncState(lib, platform.sync) : null);
	const menu = setMenu(new MenuState());
	const toasts = setToast(new ToastState());

	type Pane = 'tree' | 'list' | 'edit';
	type DialogState =
		| { kind: 'add' }
		| { kind: 'new-folder'; parentId: string | null }
		| { kind: 'rename-folder'; id: string }
		| { kind: 'move'; what: 'folder' | 'bookmark'; id: string }
		| { kind: 'transfer' }
		| null;

	let width = $state(0);
	let chosenFolder = $state(UNSORTED_ID);
	let editing = $state<string | null>(null);
	let query = $state('');
	let pane = $state<Pane>('list');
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

	const showTree = $derived(columns >= 2 || pane === 'tree');
	const showList = $derived(columns === 3 || (columns === 2 && !edited) || (columns === 1 && (pane === 'list' || (pane === 'edit' && !edited))));
	const showEdit = $derived(!!edited && (columns >= 2 || pane === 'edit'));
	/** The panes in view side by side: wide windows show the edit pane only while a bookmark is being edited. */
	const shownColumns = $derived(columns === 3 && !edited ? 2 : columns);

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

	async function showFolders() {
		pane = 'tree';
		await tick();
		document.querySelector<HTMLElement>('[role="tree"] [tabindex="0"]')?.focus();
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
		move: (id) => (dialog = { kind: 'move', what: 'folder', id }),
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
		move: (id) => (dialog = { kind: 'move', what: 'bookmark', id }),
		trash: trashBookmarkAndTell
	};

	function folderMenu(id: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) {
		const f = liveFolder(lib.library, id);
		if (f) menu.open({ label: `Actions for ${f.name}`, items: folderActions(f, folderHandlers), at, trigger, keyboard });
	}

	function bookmarkMenu(id: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) {
		const b = lib.library.bookmarks.get(id);
		if (b) menu.open({ label: `Actions for ${shownTitle(b)}`, items: bookmarkActions(b, bookmarkHandlers), at, trigger, keyboard });
	}
</script>

<svelte:window onkeydown={onWindowKey} />

<div class={['app', columns >= 2 && 'side-by-side']} bind:clientWidth={width}>
	<header class="bar">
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
				oninput={() => columns === 1 && pane !== 'list' && (pane = 'list')}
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
				<button type="button" class="primary" onclick={() => (dialog = { kind: 'add' })} disabled={lib.phase !== 'ready'}><Plus />Add bookmark</button>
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
		<div class="panes" style:--columns={shownColumns}>
			{#if showTree}
				<nav class="pane tree-pane" aria-labelledby="folders-heading">
					<div class="pane-head">
						<h2 id="folders-heading" class="pane-heading">Folders</h2>
						<button type="button" class="icon-button" aria-label="New folder" title="New folder" onclick={() => (dialog = { kind: 'new-folder', parentId: null })}><Plus /></button>
					</div>
					<FolderTree
						library={lib.library}
						selected={folderId}
						{expanded}
						menuFor={menuFolder}
						onselect={chooseFolder}
						onactivate={() => columns === 1 && (pane = 'list')}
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
				</nav>
			{/if}

			{#if showList}
				<section class="pane list-pane" aria-labelledby="list-heading">
					<div class="list-head">
						{#if columns === 1}
							<button type="button" class="back" onclick={showFolders}>Folders</button>
						{/if}
						<h2 id="list-heading" class="list-heading" tabindex="-1">{searching ? 'Search results' : folderPath(lib.library, folderId)}</h2>
						<p class="count" role="status">
							{bookmarks.length}
							{bookmarks.length === 1 ? 'bookmark' : 'bookmarks'}{searching ? ` match "${query.trim()}"` : ''}
						</p>
					</div>
					<BookmarkList library={lib.library} {bookmarks} selected={edited?.id ?? null} showFolder={searching} menuFor={menuBookmark} onedit={edit} onmenu={bookmarkMenu}>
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
		id={moving.id}
		ondone={(into) => {
			if (moving.what === 'folder') reveal(moving.id);
			else if (into) reveal(into);
		}}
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
		grid-template-columns: auto minmax(0, 36rem) auto;
		grid-template-areas: 'name search add';
		justify-content: start;
		align-items: center;
		gap: var(--space-2) var(--space-4);
		padding: var(--space-2) var(--space-4);
		border-bottom: 1px solid var(--line);
		background: var(--surface);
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
	/* Narrow (the side panel, phones): the name and Add bookmark on one row, search across the next. */
	@media (max-width: 679px) {
		.bar {
			grid-template-columns: 1fr auto;
			grid-template-areas: 'name add' 'search search';
			justify-content: stretch;
		}
	}
	.panes {
		flex: 1;
		display: grid;
		grid-template-columns: repeat(var(--columns), minmax(0, 1fr));
	}
	.panes[style*='--columns: 2'] {
		grid-template-columns: minmax(14rem, 18rem) minmax(0, 1fr);
	}
	.panes[style*='--columns: 3'] {
		grid-template-columns: minmax(14rem, 18rem) minmax(0, 1.4fr) minmax(20rem, 1fr);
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
	.back {
		flex-basis: 100%;
		justify-self: start;
		max-width: max-content;
		margin-bottom: var(--space-2);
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
</style>
