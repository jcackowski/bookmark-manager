<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import { onMount, tick } from 'svelte';
	import { findByUrl, homeOf, savePage } from '#lib/core/library.ts';
	import { shownUrl, UNSORTED_ID } from '#lib/core/types.ts';
	import { getPlatform, type Page } from '#lib/platform.ts';
	import EditPanel from '#lib/ui/EditPanel/index.ts';
	import FolderList from '#lib/ui/FolderList.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';
	import { recentFolders, rememberFolder } from '#lib/ui/recent-folders.ts';

	/**
	 * The page in view (the extension side panel's Save tab). Unsaved, it's a list of folders, the ones used last first:
	 * choosing one saves the page there. Saved, it says so, with a link to its folder in the manager, and its bookmark is
	 * edited right here: "Saved" for `justSaved`, the bookmark just made for the page in view, "Already saved" for any
	 * other. It follows the page: another tab or address shows that page.
	 */
	let { ontrash }: { ontrash: (id: string) => Promise<void> } = $props();

	const platform = getPlatform();
	const lib = getLibrary();
	const id = $props.id();

	let page = $state.raw<Page | null>(null);
	let checked = $state(false);
	/** The bookmark just made for the page in view. */
	let justSaved = $state<string | null>(null);
	/** The page as the browser's own controls last read it, with pictures the panel may not be able to read itself. */
	let read: Page | null = null;
	let folders: FolderList | undefined = $state();
	let editPanel: EditPanel | undefined = $state();

	const onWeb = $derived(!!page && /^https?:/i.test(page.url));
	const existing = $derived(page && onWeb ? findByUrl(lib.library, page.url) : undefined);
	const home = $derived(existing ? homeOf(lib.library, existing) : UNSORTED_ID);
	const title = $derived(page ? page.title.trim() || shownUrl(page.url) : '');

	/** Looks at the page in view again. */
	async function refresh() {
		let next = (await platform.beside?.currentPage()) ?? null;
		if (next && next.url === read?.url) next = { ...next, image: next.image || read.image, icon: read.icon || next.icon };
		if (next?.url !== page?.url || next?.title !== page?.title) {
			page = next;
			// Back on that page later, it's a page saved before.
			if (justSaved && existing?.id !== justSaved) justSaved = null;
		}
		// A preview image or icon can turn up after the page has loaded.
		else if (page && next && (next.image !== page.image || next.icon !== page.icon)) page = { ...page, image: next.image, icon: next.icon };
		checked = true;
	}

	onMount(() => {
		void refresh().then(focusFirst);
		return platform.beside?.watch(() => void refresh());
	});

	/** Takes the pictures of a page read by the browser's own controls. */
	export async function takePictures(from: Page) {
		read = from;
		await refresh();
	}

	/**
	 * Shows the page the shortcut or the right-click menu was used on, ready to choose a folder: focus goes to the filter
	 * box, or for a page saved before to its bookmark's title.
	 */
	export async function choose(from: Page) {
		await takePictures(from);
		await tick();
		if (existing) document.querySelector<HTMLElement>(`#${CSS.escape(id)}-saved [data-title-input]`)?.focus();
		else folders?.focusFilter();
	}

	/**
	 * As the panel opens, puts focus on the filter box, ready for a folder's name, unless something has it already. Not
	 * on touch, where it would bring up the on-screen keyboard, nor for a later page, which you may be typing in.
	 */
	async function focusFirst() {
		await tick();
		if (document.activeElement === document.body && !matchMedia('(pointer: coarse)').matches) folders?.focusFilter();
	}

	/**
	 * Saves the page into the folder chosen. Focus goes to the status, and the Folder field is tinted, as after any
	 * folder choice. An error shows in the list.
	 */
	async function save(folderId: string | null) {
		if (!page || !folderId) return;
		const p = page;
		let newId = '';
		await lib.apply((l, now, nextId) => {
			const { change, existing: before } = savePage(l, p, folderId, now, (newId = nextId()));
			// Set before the page shows as saved, so it never says "Already saved" first.
			if (!before) justSaved = newId;
			return change;
		});
		rememberFolder(folderId);
		await tick();
		// Another page may have come into view while it saved.
		if (existing?.id !== newId) return;
		focusStatus();
		editPanel?.tintFolder();
	}

	function focusStatus() {
		document.getElementById(`${id}-status`)?.focus();
	}

	/** Moves the page's bookmark to Trash; the page is then unsaved, and focus goes to its heading. */
	async function trash(bookmarkId: string) {
		await ontrash(bookmarkId);
		await tick();
		if (!document.activeElement || document.activeElement === document.body) focusStatus();
	}
</script>

{#if existing}
	<div id="{id}-saved">
		<EditPanel bind:this={editPanel} bookmark={existing} openLink={false} ontrash={() => void trash(existing.id)}>
			{#snippet heading(headingId)}
				<div class="saved">
					<h2 id={headingId} class="status"><span id="{id}-status" class="status-text" tabindex="-1"><Check />{existing.id === justSaved ? 'Saved' : 'Already saved'}</span></h2>
					{#if platform.openManager}
						<button type="button" class="show" onclick={() => platform.openManager?.({ folder: home })}>Show in library<ExternalLink /></button>
					{/if}
				</div>
			{/snippet}
		</EditPanel>
	</div>
{:else}
	<section class="quick" aria-labelledby="{id}-status">
		{#if checked && page && onWeb}
			<h2 id="{id}-status" class="page" tabindex="-1">
				<span class="ask">Choose a folder for</span>
				<span class="title" {title}>{title}</span>
			</h2>
			<!-- Another page starts the list afresh; news of the same page (its title, its icon) leaves it as it is. -->
			{#key page.url}
				<FolderList bind:this={folders} library={lib.library} kind="bookmark" recent={recentFolders(lib.library)} onchoose={save}>
					{#snippet frame(filter, list)}
						<div class="filter">{@render filter()}</div>
						{@render list()}
					{/snippet}
				</FolderList>
			{/key}
		{:else}
			<h2 id="{id}-status" class="status unsaved" tabindex="-1">{checked ? "Can't be saved" : 'Looking at the page…'}</h2>
			{#if checked}<p class="note">Only web pages can be saved: their addresses start with http or https.</p>{/if}
		{/if}
	</section>
{/if}

<style>
	.quick {
		--under-filter: calc(var(--target) + var(--space-4));
		padding: var(--space-4);
	}
	/* What's being saved: a quiet question over the page's title, two lines of it at most. */
	.page {
		margin: 0 0 var(--space-2);
	}
	.ask {
		display: block;
		font-family: var(--font);
		font-size: var(--step--1);
		font-weight: 400;
		color: var(--text-2);
	}
	.title {
		display: -webkit-box;
		-webkit-box-orient: vertical;
		-webkit-line-clamp: 2;
		line-clamp: 2;
		overflow: hidden;
		overflow-wrap: anywhere;
		font-family: var(--font-read);
		font-size: var(--step-2);
		font-weight: 600;
	}
	/* Stays in view while the folders scroll under it. */
	.filter {
		position: sticky;
		top: 0;
		z-index: 1;
		padding: var(--space-2) 0;
		background: var(--surface);
	}
	/* The page's state, in place of a heading. */
	.status {
		display: flex;
		align-items: center;
		margin: 0;
		font-size: var(--step-0);
		font-weight: 600;
	}
	.status.unsaved {
		min-height: var(--target);
		margin: calc(-1 * var(--space-2)) 0 var(--space-3);
		color: var(--text-2);
	}
	.saved {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		column-gap: var(--space-3);
	}
	.status-text {
		display: flex;
		align-items: center;
		gap: var(--space-1);
	}
	.status-text > :global(svg) {
		color: var(--ok);
	}
	/* Opens the manager on the bookmark's folder: a link in looks. */
	.show {
		display: inline-flex;
		gap: var(--space-1);
		padding: 0;
		border: none;
		background: none;
		color: var(--accent);
		font-weight: 600;
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}
	.show > :global(svg) {
		width: 1em;
		height: 1em;
	}
	.show:hover {
		background: none;
		text-decoration-thickness: 2px;
	}
	.note {
		margin: 0 0 var(--space-3);
		color: var(--text-2);
	}
</style>
