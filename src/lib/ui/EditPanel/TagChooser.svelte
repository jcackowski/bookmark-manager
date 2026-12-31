<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import { untrack } from 'svelte';
	import { findTag, liveTag, tagBookmarks, tagChooserGroups, tagCounts, tagsMatching, untagBookmarks } from '#lib/core/library.ts';
	import { cleanTagName } from '#lib/core/tags.ts';
	import type { BookmarkRecord } from '#lib/core/types.ts';
	import Dialog from '#lib/ui/Dialog.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/**
	 * Chooses a bookmark's tags in a modal dialog: every tag with a checkbox, and a box that finds or creates one. Ticking
	 * or unticking a box saves at once. The list keeps the order it opened with (the bookmark's own tags, then recent
	 * ones, then the rest by name), so nothing moves under the pointer; a tag created here joins the bookmark's own.
	 * Typing lists the tags whose names hold the text, then one to create it when no tag has that name; Enter ticks the
	 * tag with that name, or creates it. Down and Up move between the box and the checkboxes.
	 */
	interface Props {
		/** The bookmark, kept up to date: its tags tick the boxes. */
		bookmark: BookmarkRecord;
		/** Called after each change is saved. */
		onchange: () => void;
		onclose: () => void;
	}

	let { bookmark, onchange, onclose }: Props = $props();

	const lib = getLibrary();
	const id = $props.id();
	const OWN = 'On this bookmark';

	/** The groups as the dialog opened, by tag id. */
	const opened = untrack(() => tagChooserGroups(lib.library, bookmark).map((g) => ({ heading: g.heading, ids: g.tags.map((t) => t.id) })));
	/** Tags created here, listed after the bookmark's own. */
	let made = $state<string[]>([]);
	let query = $state('');
	let error = $state('');
	/** Said to screen readers after a tag is put on or taken off. */
	let announcement = $state('');
	let body: HTMLElement | undefined = $state();
	let input: HTMLInputElement | undefined = $state();

	const typed = $derived(cleanTagName(query));
	const counts = $derived(tagCounts(lib.library));
	const groups = $derived.by(() => {
		if (typed) return [{ heading: null, ids: tagsMatching(lib.library, typed).map((t) => t.id) }];
		const out = opened.some((g) => g.heading === OWN) ? opened : [{ heading: OWN, ids: [] }, ...opened];
		return out
			.map((g) => ({ heading: g.heading, ids: (g.heading === OWN ? [...g.ids, ...made] : g.ids).filter((t) => liveTag(lib.library, t)) }))
			.filter((g) => g.ids.length > 0);
	});
	/** The name to offer as a new tag, or '' when nothing is typed or a tag has that name. */
	const newName = $derived(typed && !findTag(lib.library, typed) ? typed : '');
	const firstId = $derived(groups[0]?.ids[0]);

	const isOn = (tagId: string) => !!bookmark.tags[tagId]?.on;

	async function toggle(box: HTMLInputElement, tagId: string) {
		const on = box.checked;
		const name = liveTag(lib.library, tagId)?.name ?? '';
		error = '';
		try {
			await lib.apply((l, now) => (on ? tagBookmarks(l, [bookmark.id], name, now) : untagBookmarks(l, [bookmark.id], tagId, now)));
			announcement = `Tag ${name} ${on ? 'added' : 'removed'}.`;
			onchange();
		} catch (e) {
			error = (e as Error).message;
			box.checked = isOn(tagId);
		}
	}

	/** Puts the tag of this name on the bookmark, making it when there's none; then clears the box. */
	async function add(name: string) {
		error = '';
		try {
			await lib.apply((l, now) => tagBookmarks(l, [bookmark.id], name, now));
		} catch (e) {
			error = (e as Error).message;
			return;
		}
		const tag = findTag(lib.library, name);
		if (tag && !opened.some((g) => g.ids.includes(tag.id)) && !made.includes(tag.id)) made.push(tag.id);
		announcement = `Tag ${tag?.name ?? name} added.`;
		query = '';
		onchange();
	}

	/** The checkboxes and the create button, in the order shown. */
	function stops(): HTMLElement[] {
		return [...(body?.querySelectorAll<HTMLElement>('input[type="checkbox"], .create') ?? [])];
	}

	function onBoxKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			stops()[0]?.focus();
		} else if (e.key === 'Enter') {
			e.preventDefault();
			if (!typed) return;
			const tag = findTag(lib.library, typed);
			if (tag && isOn(tag.id)) query = '';
			else void add(typed);
		}
	}

	function onListKey(e: KeyboardEvent) {
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
		const all = stops();
		const at = all.indexOf(e.target as HTMLElement);
		if (at < 0) return;
		e.preventDefault();
		const next = at + (e.key === 'ArrowDown' ? 1 : -1);
		if (next < 0) input?.focus();
		else all[Math.min(next, all.length - 1)]?.focus();
	}
</script>

<Dialog title="Tags" large closeButton panel {onclose}>
	{#snippet top()}
		<!-- In the dialog's header, which stays put while the tags scroll; the error shows under it, in view. -->
		<!-- svelte-ignore a11y_autofocus -->
		<input
			type="search"
			bind:this={input}
			bind:value={query}
			placeholder="Find or create a tag…"
			aria-label="Find or create a tag"
			aria-describedby="{id}-error"
			autocomplete="off"
			autofocus
			oninput={() => (error = '')}
			onkeydown={onBoxKey}
		/>
		<p id="{id}-error" class="error" role="alert">{error}</p>
	{/snippet}
	<!-- svelte-ignore a11y_no_static_element_interactions -->
	<div class="chooser" bind:this={body} onkeydown={onListKey}>
		{#each groups as group, g (group.heading ?? 'found')}
			<div role="group" aria-labelledby={group.heading ? `${id}-group-${g}` : undefined} aria-label={group.heading ? undefined : 'Tags found'}>
				{#if group.heading}<h3 id="{id}-group-{g}" class="heading">{group.heading}</h3>{/if}
				<ul>
					{#each group.ids as tagId (tagId)}
						{@const count = counts.get(tagId) ?? 0}
						<li>
							<label>
								<input
									type="checkbox"
									checked={isOn(tagId)}
									data-touch-focus={tagId === firstId ? '' : undefined}
									onchange={(e) => void toggle(e.currentTarget, tagId)}
								/>
								<span class="name">{liveTag(lib.library, tagId)?.name}</span>
								{#if count}
									<span class="count"><span class="visually-hidden">, </span>{count}<span class="visually-hidden"> {count === 1 ? 'bookmark' : 'bookmarks'}</span></span>
								{/if}
							</label>
						</li>
					{/each}
				</ul>
			</div>
		{/each}
		{#if newName}
			<!-- After any matches, so Enter on a match doesn't make a copy. -->
			<button type="button" class="create" onclick={() => void add(newName)}><Plus />Create tag “{newName}”</button>
		{:else if !typed && !groups.length}
			<p class="hint">No tags yet. Type a name above to create one.</p>
		{/if}
	</div>
	<p class="visually-hidden" role="status">{announcement}</p>
</Dialog>

<style>
	.chooser {
		display: flex;
		flex-direction: column;
		gap: 1px;
	}
	ul {
		display: flex;
		flex-direction: column;
		gap: 1px;
		list-style: none;
		margin: 0;
		padding: 0;
	}
	.heading {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--target);
		margin: 0;
		padding: 0 var(--space-3);
		font: inherit;
		font-size: var(--step--1);
		color: var(--text-2);
	}
	/* A faint line from the heading to the list's edge. */
	.heading::after {
		content: '';
		flex: 1;
		height: 1px;
		background: var(--line);
	}
	label {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--target);
		margin: 0;
		padding: 0 var(--space-3);
		border-radius: var(--radius);
		font-weight: 400;
		cursor: pointer;
	}
	@media (hover: hover) {
		label:hover {
			background: var(--surface-2);
		}
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.count {
		color: var(--text-2);
		font-size: var(--step--1);
		font-variant-numeric: tabular-nums;
	}
	/* The row that makes a tag of what was typed: quiet, like a tag row, with the plus icon. */
	.create {
		display: flex;
		justify-content: flex-start;
		gap: var(--space-3);
		padding: 0 var(--space-3);
		border: none;
		background: transparent;
		font-weight: 400;
		text-align: start;
		overflow-wrap: anywhere;
	}
	/* The checkbox's size, so the text lines up with the tags' names. */
	.create :global(svg) {
		flex: none;
		width: 1rem;
		height: 1rem;
		color: var(--text-2);
	}
	@media (hover: hover) {
		.create:hover {
			background: var(--surface-2);
		}
	}
	.hint {
		padding: 0 var(--space-3);
	}
	.error {
		margin: var(--space-2) 0 0;
	}
	.error:empty {
		display: none;
	}
</style>
