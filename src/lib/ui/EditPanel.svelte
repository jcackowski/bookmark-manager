<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import X from '@lucide/svelte/icons/x';
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import { editBookmark } from '#lib/core/library.ts';
	import type { BookmarkRecord } from '#lib/core/types.ts';
	import { getLibrary } from '#lib/ui/library.svelte.ts';
	import FolderPicker from '#lib/ui/FolderPicker.svelte';
	import TagField from '#lib/ui/TagField.svelte';
	import TitleField from '#lib/ui/TitleField.svelte';
	import Tip from '#lib/ui/Tip.svelte';
	import { getToast } from '#lib/ui/toast.svelte.ts';

	/**
	 * Edits one bookmark: your own title (at the top, edited in place), its folder, its tags, your notes and its address.
	 * There's no Save: the notes save a moment after you stop typing, the title and the address when you leave them (so
	 * a half-typed address isn't refused), the folder and tags when they're chosen, and anything left when the panel
	 * closes. `ontrash` moves the bookmark to Trash.
	 * `openLink` shows a link that opens the bookmark in a new tab (off where the bookmark is the page in view).
	 */
	interface Props {
		bookmark: BookmarkRecord;
		/** Closes the panel; without it there's no close button (the side panel's Save tab, which follows the page). */
		onclose?: () => void;
		ontrash: () => void;
		openLink?: boolean;
		headingLevel?: 2 | 3;
		/** Takes the "Edit bookmark" heading's place; it must hold a heading with the id `${headingId}`. */
		heading?: Snippet<[headingId: string]>;
	}

	let { bookmark, onclose, ontrash, openLink = true, headingLevel = 2, heading }: Props = $props();

	const lib = getLibrary();
	const toasts = getToast();
	const id = $props.id();
	/** How long typing must pause before the title and notes save. */
	const PAUSE = 500;
	/** How long "Saved" shows in the header after a save. */
	const SAVED_FOR = 2000;

	type Fields = { title: string; notes: string; url: string; folderId: string };
	type Field = keyof Fields;
	const FIELDS: Field[] = ['title', 'notes', 'url', 'folderId'];
	const fieldsOf = (b: BookmarkRecord): Fields => ({ title: b.title, notes: b.notes, url: b.url, folderId: b.folderId });

	let fields = $state(fieldsOf(untrack(() => bookmark)));
	/** The bookmark as last seen: a field that still matches it hasn't been edited here. */
	let seen = untrack(() => bookmark);
	/** Why the address couldn't be saved, shown under it until it can be. */
	let urlError = $state('');
	let saved = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	let savedTimer: ReturnType<typeof setTimeout> | undefined;

	// When the bookmark changes (a save from here or another page), the fields you haven't edited follow it. Another
	// bookmark first saves what was left of this one, then starts afresh.
	$effect.pre(() => {
		const b = bookmark;
		untrack(() => {
			if (b.id !== seen.id) {
				void save(FIELDS);
				fields = fieldsOf(b);
				urlError = '';
				saved = false;
			} else {
				for (const k of FIELDS) if (fields[k] === seen[k]) fields[k] = b[k];
			}
			seen = b;
		});
	});

	onDestroy(() => {
		clearTimeout(savedTimer);
		void save(FIELDS);
	});

	/**
	 * Saves the fields given that differ from the bookmark. The address goes on its own, so one that can't be saved
	 * doesn't hold back the others. True when there was nothing to save or it all saved.
	 */
	async function save(which: Field[]): Promise<boolean> {
		clearTimeout(timer);
		const others = await saveSome(which.filter((k) => k !== 'url'));
		return which.includes('url') ? (await saveSome(['url'])) && others : others;
	}

	async function saveSome(which: Field[]): Promise<boolean> {
		const target = seen.id;
		const isUrl = which.length === 1 && which[0] === 'url';
		const input: Partial<Fields> = {};
		for (const k of which) if (fields[k] !== seen[k]) input[k] = fields[k];
		if (!Object.keys(input).length) {
			// Back to the saved address: nothing is wrong with it any more.
			if (isUrl && target === seen.id) urlError = '';
			return true;
		}
		try {
			await lib.apply((l, now) => editBookmark(l, target, input, now));
			if (target === seen.id) {
				if (isUrl) urlError = '';
				showSaved();
			}
			return true;
		} catch (err) {
			const message = (err as Error).message;
			// Under the address while this bookmark is open; otherwise (closed, or another one opened) where it's seen.
			if (isUrl && target === seen.id) urlError = message;
			else toasts.show(isUrl ? `The address wasn't saved: ${message}` : message);
			return false;
		}
	}

	function showSaved() {
		saved = true;
		clearTimeout(savedTimer);
		savedTimer = setTimeout(() => (saved = false), SAVED_FOR);
	}

	function typed() {
		clearTimeout(timer);
		timer = setTimeout(() => void save(['notes']), PAUSE);
	}

	/** Saves everything now, before the panel or the page goes. False, with focus on it, when the address can't be saved. */
	export async function finish(): Promise<boolean> {
		if (await save(FIELDS)) return true;
		if (urlError) document.getElementById(`${id}-url`)?.focus();
		return false;
	}

	async function close() {
		if (await finish()) onclose?.();
	}
</script>

{#snippet title()}
	<TitleField
		title={fields.title}
		pageTitle={bookmark.pageTitle}
		url={bookmark.url}
		onchange={(t) => {
			fields.title = t;
			void save(['title']);
		}}
	/>
{/snippet}

<section class="panel" aria-labelledby="{id}-heading">
	<div class="head">
		{#if heading}
			<div class="heading-at">{@render heading(`${id}-heading`)}</div>
		{:else}
			<!-- The title under this row stands in for the heading on screen; the panel keeps its name for screen readers. -->
			<svelte:element this={`h${headingLevel}`} id="{id}-heading" class="visually-hidden">Edit bookmark</svelte:element>
		{/if}
		<!-- In the header, which is always the close button's height, so it comes and goes without moving anything. -->
		<span class={['saved', saved && 'shown']} aria-hidden="true"><Check />Saved</span>
		<span class="visually-hidden" role="status">{saved ? 'Saved' : ''}</span>
		{#if onclose}
			<Tip text="Close"><button type="button" class="icon-button" aria-label="Close" onclick={close}><X /></button></Tip>
		{/if}
	</div>
	<form onsubmit={(e) => e.preventDefault()} novalidate>
		<!-- Its own row under the header, so a long title has the pane's whole width. -->
		<div class="field">{@render title()}</div>
		<div class="field">
			<label for="{id}-folder" id="{id}-folder-label">Folder</label>
			<FolderPicker
				id="{id}-folder"
				library={lib.library}
				value={fields.folderId}
				onchange={(folderId) => {
					fields.folderId = folderId;
					return save(['folderId']);
				}}
			/>
		</div>
		<div class="field">
			<label for="{id}-tags" id="{id}-tags-label">Tags</label>
			<!-- Another bookmark starts with an empty box. -->
			{#key bookmark.id}<TagField id="{id}-tags" {bookmark} onsaved={showSaved} />{/key}
		</div>
		<div class="field">
			<label for="{id}-notes">Notes</label>
			<textarea id="{id}-notes" bind:value={fields.notes} oninput={typed}></textarea>
		</div>
		<div class="field">
			<label for="{id}-url">Address</label>
			<input
				id="{id}-url"
				bind:value={fields.url}
				onchange={() => void save(['url'])}
				type="url"
				inputmode="url"
				autocomplete="off"
				aria-invalid={urlError ? 'true' : undefined}
				aria-describedby={urlError ? `${id}-url-error` : undefined}
			/>
			<!-- A line kept for it, so the fields below don't move when it shows. -->
			<p id="{id}-url-error" class="url-error error" role="alert">{urlError}</p>
		</div>
		<div class="actions">
			<button type="button" class="danger" onclick={ontrash}><Trash2 />Move to Trash</button>
			{#if openLink}
				<a class="button" href={bookmark.url} target="_blank" rel="noopener noreferrer">Open in new tab<ExternalLink /></a>
			{/if}
		</div>
	</form>
</section>

<style>
	.panel {
		padding: var(--space-4);
	}
	/* "Saved" at the start (where the side panel's status sits, before it) and × at the end. */
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		min-height: var(--target);
		margin: calc(-1 * var(--space-2)) calc(-1 * var(--space-2)) var(--space-1) 0;
	}
	.heading-at {
		flex: 1;
		min-width: 0;
	}
	.saved {
		display: inline-flex;
		align-items: center;
		flex: none;
		gap: var(--space-1);
		color: var(--ok);
		font-size: var(--step--1);
		opacity: 0;
		transition: opacity 300ms var(--ease-out);
	}
	.saved.shown {
		opacity: 1;
		transition-duration: 150ms;
	}
	.url-error {
		min-height: 1lh;
		margin: var(--space-1) 0 0;
		font-size: var(--step--1);
	}
	.actions {
		display: flex;
		gap: var(--space-2);
		flex-wrap: wrap;
	}
</style>
