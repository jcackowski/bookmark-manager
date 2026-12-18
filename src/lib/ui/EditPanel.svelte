<script lang="ts">
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import X from '@lucide/svelte/icons/x';
	import { onDestroy, untrack } from 'svelte';
	import { editBookmark, folderOptions } from '#lib/core/library.ts';
	import type { BookmarkRecord } from '#lib/core/types.ts';
	import { getLibrary } from '#lib/ui/library.svelte.ts';
	import Tip from '#lib/ui/Tip.svelte';

	/**
	 * Edits one bookmark: your own title, your notes, its address and its folder. There's no Save: the title and notes
	 * save a moment after you stop typing, the address when you leave it (so a half-typed one isn't refused), the folder
	 * when it's chosen, and anything left when the panel closes. `ontrash` moves the bookmark to Trash.
	 */
	let { bookmark, onclose, ontrash, headingLevel = 2 }: { bookmark: BookmarkRecord; onclose: () => void; ontrash: () => void; headingLevel?: 2 | 3 } = $props();

	const lib = getLibrary();
	const id = $props.id();
	/** How long typing must pause before the title and notes save. */
	const PAUSE = 500;

	type Fields = { title: string; notes: string; url: string; folderId: string };
	type Field = keyof Fields;
	const FIELDS: Field[] = ['title', 'notes', 'url', 'folderId'];
	const fieldsOf = (b: BookmarkRecord): Fields => ({ title: b.title, notes: b.notes, url: b.url, folderId: b.folderId });

	let fields = $state(fieldsOf(untrack(() => bookmark)));
	/** The bookmark as last seen: a field that still matches it hasn't been edited here. */
	let seen = untrack(() => bookmark);
	let error = $state('');
	let saved = $state(false);
	let timer: ReturnType<typeof setTimeout> | undefined;
	const options = $derived(folderOptions(lib.library));

	// When the bookmark changes (a save from here or another page), the fields you haven't edited follow it. Another
	// bookmark first saves what was left of this one, then starts afresh.
	$effect.pre(() => {
		const b = bookmark;
		untrack(() => {
			if (b.id !== seen.id) {
				void save(FIELDS);
				fields = fieldsOf(b);
				error = '';
				saved = false;
			} else {
				for (const k of FIELDS) if (fields[k] === seen[k]) fields[k] = b[k];
			}
			seen = b;
		});
	});

	onDestroy(() => void save(FIELDS));

	/** Saves the fields given that differ from the bookmark. True when there was nothing to save or it saved. */
	async function save(which: Field[]): Promise<boolean> {
		clearTimeout(timer);
		const target = seen.id;
		const input: Partial<Fields> = {};
		for (const k of which) if (fields[k] !== seen[k]) input[k] = fields[k];
		if (!Object.keys(input).length) return true;
		try {
			await lib.apply((l, now) => editBookmark(l, target, input, now));
			if (target === seen.id) {
				error = '';
				saved = true;
			}
			return true;
		} catch (err) {
			if (target === seen.id) error = (err as Error).message;
			return false;
		}
	}

	function typed() {
		saved = false;
		clearTimeout(timer);
		timer = setTimeout(() => void save(['title', 'notes']), PAUSE);
	}

	/** Saves everything first; with an address that can't be saved, stays open on it. */
	async function close() {
		if (await save(FIELDS)) onclose();
		else document.getElementById(`${id}-url`)?.focus();
	}
</script>

<section class="panel" aria-labelledby="{id}-heading">
	<div class="head">
		<svelte:element this={`h${headingLevel}`} id="{id}-heading" class="heading">Edit bookmark</svelte:element>
		<Tip text="Close"><button type="button" class="icon-button" aria-label="Close" onclick={close}><X /></button></Tip>
	</div>
	<form onsubmit={(e) => e.preventDefault()} novalidate>
		<div class="field">
			<label for="{id}-title">Your title</label>
			<input id="{id}-title" bind:value={fields.title} oninput={typed} autocomplete="off" placeholder={bookmark.pageTitle || undefined} aria-describedby="{id}-title-hint" />
			<p id="{id}-title-hint" class="hint">
				{bookmark.pageTitle ? `Shown instead of the page's title, "${bookmark.pageTitle}". Leave empty to use the page's.` : 'Shown instead of the address. Leave empty to show the address.'}
			</p>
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
				oninput={() => (saved = false)}
				onchange={() => void save(['url'])}
				type="url"
				inputmode="url"
				autocomplete="off"
				aria-invalid={error ? 'true' : undefined}
				aria-describedby={error ? `${id}-status` : undefined}
			/>
		</div>
		<div class="field">
			<label for="{id}-folder">Folder</label>
			<select id="{id}-folder" bind:value={fields.folderId} onchange={() => void save(['folderId'])}>
				{#each options as o (o.id)}
					<option value={o.id}>{o.label}</option>
				{/each}
			</select>
		</div>
		<p id="{id}-status" class="status" role="status">
			{#if error}<span class="error">{error}</span>{:else if saved}Saved.{/if}
		</p>
		<div class="actions">
			<button type="button" class="danger" onclick={ontrash}><Trash2 />Move to Trash</button>
		</div>
	</form>
</section>

<style>
	.panel {
		padding: var(--space-4);
	}
	.head {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		margin: calc(-1 * var(--space-2)) calc(-1 * var(--space-2)) var(--space-4) 0;
	}
	.heading {
		font-family: var(--font-read);
		font-size: var(--step-2);
		font-weight: 600;
		margin: 0;
	}
	.status {
		min-height: 1lh;
		margin: 0 0 var(--space-2);
		color: var(--ok);
	}
	.actions {
		display: flex;
		gap: var(--space-2);
		flex-wrap: wrap;
	}
</style>
