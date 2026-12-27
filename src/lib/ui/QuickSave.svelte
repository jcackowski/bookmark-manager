<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import { onMount, tick } from 'svelte';
	import { findByUrl, folderPath, homeOf, liveFolder, savePage } from '#lib/core/library.ts';
	import { shownUrl, UNSORTED_ID } from '#lib/core/types.ts';
	import { getPlatform, type Page } from '#lib/platform.ts';
	import EditPanel from '#lib/ui/EditPanel/index.ts';
	import FolderChooser from '#lib/ui/FolderChooser.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/**
	 * The page in view (the extension side panel's Save tab). Unsaved, it can be saved with its title, which can be
	 * changed: Save page opens the folder chooser, with the last folder saved to ticked, and choosing a folder saves it
	 * there. Saved, it says where, with a link to that folder in the manager, and its bookmark is edited right here:
	 * "Saved in" for `justSaved`, the bookmark just made for the page in view, "Already saved in" for any other. It
	 * follows the page: another tab or address shows that page.
	 */
	let { justSaved = $bindable(), ontrash }: { justSaved: string | null; ontrash: (id: string) => Promise<void> } = $props();

	const FOLDER_KEY = 'quick-save-folder';
	const platform = getPlatform();
	const lib = getLibrary();
	const id = $props.id();

	let page = $state.raw<Page | null>(null);
	let checked = $state(false);
	let title = $state('');
	/** The folder last saved to, ticked in the chooser. */
	let last = $state(localStorage.getItem(FOLDER_KEY) ?? UNSORTED_ID);
	let choosing = $state(false);
	let saveButton: HTMLButtonElement | undefined = $state();

	const lastFolder = $derived(liveFolder(lib.library, last) ? last : UNSORTED_ID);
	const onWeb = $derived(!!page && /^https?:/i.test(page.url));
	const existing = $derived(page && onWeb ? findByUrl(lib.library, page.url) : undefined);
	const home = $derived(existing ? homeOf(lib.library, existing) : UNSORTED_ID);

	/** Looks at the page in view again. */
	export async function refresh() {
		const next = (await platform.beside?.currentPage()) ?? null;
		if (next?.url !== page?.url || next?.title !== page?.title) {
			page = next;
			title = next?.title ?? '';
			// Back on that page later, it's a page saved before.
			if (justSaved && existing?.id !== justSaved) justSaved = null;
		}
		// A preview image or icon can turn up after the page has loaded; it doesn't touch a title being typed.
		else if (page && next && (next.image !== page.image || next.icon !== page.icon)) page = { ...page, image: next.image, icon: next.icon };
		checked = true;
	}

	onMount(() => {
		void refresh();
		return platform.beside?.watch(() => void refresh());
	});

	/** Saves the page into the folder chosen. An error shows in the chooser, which then stays open. */
	async function save(folderId: string | null) {
		if (!page || !folderId) return;
		const p = page;
		const { bookmarks } = await lib.apply((l, now, newId) => savePage(l, p, folderId, now, newId(), title).change);
		justSaved = bookmarks[0]?.id ?? null;
		localStorage.setItem(FOLDER_KEY, folderId);
		last = folderId;
	}

	/** After the chooser: focus goes to the status, which now says where the page went, or back to Save page. */
	async function closeChooser() {
		choosing = false;
		await tick();
		(existing ? document.getElementById(`${id}-status`) : saveButton)?.focus();
	}

	/** Moves the page's bookmark to Trash; the page is then unsaved, and focus goes to its status. */
	async function trash(bookmarkId: string) {
		await ontrash(bookmarkId);
		await tick();
		if (!document.activeElement || document.activeElement === document.body) document.getElementById(`${id}-status`)?.focus();
	}
</script>

{#if existing}
	<EditPanel bookmark={existing} openLink={false} ontrash={() => void trash(existing.id)}>
		{#snippet heading(headingId)}
			<h2 id={headingId} class="status saved">
				<span id="{id}-status" class="status-text" tabindex="-1"
					><Check />{existing.id === justSaved ? 'Saved in' : 'Already saved in'} {#if platform.openManager}<button type="button" class="folder-link" onclick={() => platform.openManager?.({ folder: home })}
							>{folderPath(lib.library, home)}</button
						>{:else}{folderPath(lib.library, home)}{/if}</span
				>
			</h2>
		{/snippet}
	</EditPanel>
{:else}
	<section class="quick" aria-labelledby="{id}-status">
		<h2 id="{id}-status" class="status" tabindex="-1">
			{#if !checked}Looking at the page…{:else if onWeb}Unsaved{:else}Can't be saved{/if}
		</h2>
		{#if checked && page && onWeb}
			<form
				onsubmit={(e) => {
					e.preventDefault();
					choosing = true;
				}}
				novalidate
			>
				<div class="field">
					<label for="{id}-title">Title</label>
					<input id="{id}-title" bind:value={title} autocomplete="off" aria-describedby="{id}-url" />
					<p id="{id}-url" class="hint url">{shownUrl(page.url)}</p>
				</div>
				<button type="submit" class="primary" aria-haspopup="dialog" bind:this={saveButton}>Save page</button>
			</form>
		{:else if checked}
			<p class="note">Only web pages can be saved: their addresses start with http or https.</p>
		{/if}
	</section>
{/if}

{#if choosing}
	<FolderChooser title="Save to folder" library={lib.library} kind="bookmark" value={lastFolder} onchoose={save} onclose={closeChooser} />
{/if}

<style>
	.quick {
		padding: var(--space-4);
	}
	/* The page's state, in place of a heading: "Unsaved", or a tick and where it's saved. */
	.status {
		display: flex;
		align-items: center;
		min-height: var(--target);
		margin: calc(-1 * var(--space-2)) 0 var(--space-3);
		font-size: var(--step-0);
		font-weight: 600;
		color: var(--text-2);
	}
	.status.saved {
		margin: 0;
		color: var(--text);
	}
	.status-text {
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.status-text > :global(svg) {
		vertical-align: -0.2em;
		margin-right: var(--space-1);
		color: var(--ok);
	}
	/* The folder, as a link: it opens the manager there. */
	.folder-link {
		display: inline;
		min-height: 0;
		padding: 0;
		border: none;
		border-radius: 0;
		background: none;
		color: var(--accent);
		font-weight: 600;
		text-align: start;
		text-decoration: underline;
		text-underline-offset: 0.15em;
	}
	.folder-link:hover {
		background: none;
		text-decoration-thickness: 2px;
	}
	.note {
		margin: 0 0 var(--space-3);
		color: var(--text-2);
	}
	.url {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
</style>
