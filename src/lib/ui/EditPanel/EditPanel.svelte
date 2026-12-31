<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import Check from '@lucide/svelte/icons/check';
	import ExternalLink from '@lucide/svelte/icons/external-link';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import X from '@lucide/svelte/icons/x';
	import { onDestroy, untrack, type Snippet } from 'svelte';
	import { addBookmark, editBookmark } from '#lib/core/library.ts';
	import type { BookmarkRecord } from '#lib/core/types.ts';
	import { getLibrary } from '#lib/ui/library.svelte.ts';
	import FolderPicker from './FolderPicker.svelte';
	import TagPicker from './TagPicker.svelte';
	import TitleField from './TitleField.svelte';
	import Tip from '#lib/ui/Tip.svelte';
	import { getToast } from '#lib/ui/toast.svelte.ts';

	/**
	 * Edits one bookmark: your own title, its folder, its tags, your notes and its address (first when adding).
	 * There's no Save: the notes save a moment after you stop typing, the title and the address when you leave them (so
	 * a half-typed address isn't refused), the folder and tags when they're chosen, and anything left when the panel
	 * closes. `ontrash` moves the bookmark to Trash.
	 * Given a draft (`draftBookmark`, with the id ''), it adds a new bookmark: nothing is saved until the address is
	 * left with one that can be saved, which adds the bookmark with everything filled in so far and calls `oncreated`;
	 * the parent then passes the new bookmark in and editing carries on. A draft closed without such an address leaves
	 * nothing behind. Until then the tags can't be chosen and there's no Move to Trash or link.
	 * `openLink` shows a link that opens the bookmark in a new tab (off where the bookmark is the page in view).
	 */
	interface Props {
		bookmark: BookmarkRecord;
		/** Closes the panel; without it there's no close button (the side panel's Save tab, which follows the page). */
		onclose?: () => void;
		ontrash: () => void;
		/** Called with the new bookmark's id once a draft is added. */
		oncreated?: (id: string) => void;
		openLink?: boolean;
		headingLevel?: 2 | 3;
		/** Takes the "Edit bookmark" heading's place; it must hold a heading with the id `${headingId}`. */
		heading?: Snippet<[headingId: string]>;
	}

	let { bookmark, onclose, ontrash, oncreated, openLink = true, headingLevel = 2, heading }: Props = $props();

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
	let folderPicker: FolderPicker | undefined = $state();
	let timer: ReturnType<typeof setTimeout> | undefined;
	let savedTimer: ReturnType<typeof setTimeout> | undefined;
	/** The draft being added, and the id it was added as. */
	let creating: Promise<boolean> | null = null;
	let created = '';

	const isDraft = $derived(bookmark.id === '');

	// When the bookmark changes (a save from here or another page), the fields you haven't edited follow it. Another
	// bookmark first saves what was left of this one, then starts afresh.
	$effect.pre(() => {
		const b = bookmark;
		untrack(() => {
			if (seen.id === '' && b.id !== '' && b.id === created) {
				// The draft was just added: carry on with it, saving anything typed while it was being added.
				seen = b;
				fields.url = b.url;
				void save(['title', 'notes', 'folderId']);
				return;
			}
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
		// A draft is saved once, by adding it, when its address is.
		if (seen.id === '') return which.includes('url') ? create() : true;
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
			else toasts.show({ kind: 'problem', label: isUrl ? 'Address not saved' : 'Change not saved', text: message });
			return false;
		}
	}

	/** Adds the draft with what's filled in, once it has an address; true when there's no address yet or it was added. */
	function create(): Promise<boolean> {
		creating ??= (async () => {
			if (created) return true;
			if (!fields.url.trim()) {
				urlError = '';
				return true;
			}
			let newId = '';
			const input = { url: fields.url, title: fields.title, notes: fields.notes, folderId: fields.folderId };
			try {
				await lib.apply((l, now, nextId) => addBookmark(l, input, now, (newId = nextId())));
			} catch (err) {
				urlError = (err as Error).message;
				return false;
			}
			created = newId;
			urlError = '';
			showSaved();
			oncreated?.(newId);
			return true;
		})().finally(() => (creating = null));
		return creating;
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
		// A draft whose address can't be saved is let go.
		if ((await save(FIELDS)) || seen.id === '') return true;
		if (urlError) document.getElementById(`${id}-url`)?.focus();
		return false;
	}

	/** Tints the Folder field for a moment, after its folder was chosen outside the panel. */
	export function tintFolder() {
		folderPicker?.tint();
	}

	/** Closes the panel once everything is saved; with an address that can't be, stays on it. */
	export async function close(): Promise<void> {
		if (await finish()) onclose?.();
	}
</script>

{#snippet address()}
	<div class="field">
		<label for="{id}-url">Address</label>
		<input
			id="{id}-url"
			bind:value={fields.url}
			onchange={() => void save(['url'])}
			type="url"
			inputmode="url"
			autocomplete="off"
			placeholder={isDraft ? 'https://' : undefined}
			aria-invalid={urlError ? 'true' : undefined}
			aria-describedby={urlError ? `${id}-url-error` : undefined}
		/>
		<!-- Always in the page, so the alert is read out when it fills; it takes no room while empty. -->
		<p id="{id}-url-error" class="url-error error" role="alert">{urlError}</p>
	</div>
{/snippet}

<section class="panel" aria-labelledby="{id}-heading">
	<!-- Back at the start where the pane fills a narrow window (it slid in like a screen of its own), else × at the end. -->
	<div class="head">
		{#if onclose}
			<Tip text="Back"><button type="button" class="icon-button back" aria-label="Back" onclick={close}><ArrowLeft /></button></Tip>
		{/if}
		<div class="heading-at">
			{#if heading}
				{@render heading(`${id}-heading`)}
			{:else}
				<!-- Takes focus as the pane opens (no field does, so the on-screen keyboard stays down). -->
				<svelte:element this={`h${headingLevel}`} id="{id}-heading" class="heading" tabindex="-1" data-pane-focus>{isDraft ? 'Add bookmark' : 'Edit bookmark'}</svelte:element>
			{/if}
		</div>
		<!-- In the header, which is always the close button's height, so it comes and goes without moving anything. -->
		<span class={['saved', saved && 'shown', heading && 'beside-heading']} aria-hidden="true"><Check /><span class="word">Saved</span></span>
		<span class="visually-hidden" role="status">{saved ? 'Saved' : ''}</span>
		{#if onclose}
			<Tip text="Close"><button type="button" class="icon-button close" aria-label="Close" onclick={close}><X /></button></Tip>
		{/if}
	</div>
	<form onsubmit={(e) => e.preventDefault()} novalidate>
		<!-- Filing first, as saving a page is mostly choosing where it goes; a new bookmark needs its address first. -->
		{#if isDraft}{@render address()}{/if}
		<div class="field">
			<TitleField
				id="{id}-title"
				title={fields.title}
				pageTitle={bookmark.pageTitle}
				url={bookmark.url}
				onchange={(t) => {
					fields.title = t;
					void save(['title']);
				}}
			/>
		</div>
		<div class="field">
			<label for="{id}-folder" id="{id}-folder-label">Folder</label>
			<FolderPicker
				bind:this={folderPicker}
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
			<TagPicker id="{id}-tags" {bookmark} disabledText={isDraft ? 'Add an address first' : undefined} onsaved={showSaved} />
		</div>
		<div class="field">
			<label for="{id}-notes">Notes</label>
			<textarea id="{id}-notes" bind:value={fields.notes} oninput={typed}></textarea>
		</div>
		{#if !isDraft}{@render address()}{/if}
		{#if !isDraft}
			<div class="actions">
				<button type="button" class="danger" onclick={ontrash}><Trash2 />Move to Trash</button>
				{#if openLink}
					<a class="button" href={bookmark.url} target="_blank" rel="noopener noreferrer">Open in new tab<ExternalLink /></a>
				{/if}
			</div>
		{/if}
	</form>
</section>

<style>
	.panel {
		padding: var(--space-4);
	}
	/* The heading, then "Saved" and × at the end. The buttons reach into the padding so their icons line up with the
	   fields' edges. */
	.head {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--target);
		margin: calc(-1 * var(--space-2)) calc(-1 * var(--space-2)) var(--space-3) 0;
	}
	.heading-at {
		flex: 1;
		min-width: 0;
	}
	.heading {
		margin: 0;
		font-family: var(--font-read);
		font-size: var(--step-2);
		font-weight: 600;
	}
	.back {
		display: none;
		margin-left: calc(-1 * var(--space-2));
	}
	/* A narrow window: the pane fills it, with Back at the start in place of ×. */
	@media (max-width: 679px) {
		.back {
			display: inline-flex;
		}
		.close {
			display: none;
		}
		.head {
			margin-right: 0;
		}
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
	/* In a very narrow window, the side panel's own heading needs the room: the tick is enough. */
	@media (max-width: 339px) {
		.beside-heading .word {
			display: none;
		}
	}
	.url-error {
		margin: var(--space-1) 0 0;
		font-size: var(--step--1);
	}
	.url-error:empty {
		margin: 0;
	}
	.actions {
		display: flex;
		gap: var(--space-2);
		flex-wrap: wrap;
	}
</style>
