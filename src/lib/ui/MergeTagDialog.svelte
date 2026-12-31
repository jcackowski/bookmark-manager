<script lang="ts">
	import TagIcon from '@lucide/svelte/icons/tag';
	import { tick, untrack } from 'svelte';
	import { bookmarkInTrash, liveTag, mergeTagGroups, mergeTags, tagCounts, tagsMatching } from '#lib/core/library.ts';
	import { cleanTagName } from '#lib/core/tags.ts';
	import type { TagRecord } from '#lib/core/types.ts';
	import Dialog from '#lib/ui/Dialog.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/**
	 * Merges the tag `tagId` into another, in two steps: find and choose the other tag (recent ones first), then see how many bookmarks
	 * will change and confirm. Merging puts the chosen tag on every bookmark that had this one and deletes this one.
	 * If either tag goes meanwhile (deleted on another device), merging says so and changes nothing.
	 */
	let { tagId, onmerged, onclose }: { tagId: string; onmerged: (into: TagRecord) => void; onclose: () => void } = $props();

	const lib = getLibrary();
	const id = $props.id();
	/** The tag's name as the dialog opened, so the wording holds if it's deleted meanwhile. */
	const fromName = untrack(() => liveTag(lib.library, tagId)?.name ?? '');
	let query = $state('');
	let chosen = $state<TagRecord | null>(null);
	let error = $state('');
	let busy = $state(false);
	let input: HTMLInputElement | undefined = $state();
	let body: HTMLElement | undefined = $state();

	const typed = $derived(cleanTagName(query));
	const counts = $derived(tagCounts(lib.library));
	const groups = $derived.by(() => {
		if (!typed) return mergeTagGroups(lib.library, tagId);
		const tags = tagsMatching(lib.library, typed).filter((t) => t.id !== tagId);
		return tags.length ? [{ heading: null, tags }] : [];
	});
	/** How many bookmarks the merge changes (those with this tag), and how many of them are in Trash; null when it can't be done now. */
	const changing = $derived.by(() => {
		if (!chosen) return null;
		try {
			const { bookmarks } = mergeTags(lib.library, tagId, chosen.id, new Date().toISOString());
			return { all: bookmarks.length, inTrash: bookmarks.filter((b) => bookmarkInTrash(lib.library, b)).length };
		} catch {
			return null;
		}
	});
	const noun = (n: number) => (n === 1 ? '1 bookmark' : `${n} bookmarks`);

	async function choose(t: TagRecord) {
		chosen = t;
		error = '';
		await tick();
		body?.querySelector<HTMLElement>('[data-confirm]')?.focus();
	}

	async function chooseAgain() {
		chosen = null;
		error = '';
		await tick();
		input?.focus();
	}

	async function merge(close: () => void) {
		const into = chosen;
		if (!into) return;
		busy = true;
		error = '';
		try {
			await lib.apply((l, now) => mergeTags(l, tagId, into.id, now));
			close();
			onmerged(into);
		} catch (e) {
			error = (e as Error).message;
		} finally {
			busy = false;
		}
	}

	/** Down from the box goes to the first tag; Up and Down move between the tags, and Up from the first back to the box. */
	function onListKey(e: KeyboardEvent) {
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
		const all = [...(body?.querySelectorAll<HTMLElement>('[data-choice]') ?? [])];
		const at = all.indexOf(e.target as HTMLElement);
		if (at < 0) return;
		e.preventDefault();
		const next = at + (e.key === 'ArrowDown' ? 1 : -1);
		if (next < 0) input?.focus();
		else all[Math.min(next, all.length - 1)]?.focus();
	}
</script>

<Dialog title="Merge “{fromName}” into…" large closeButton panel {onclose}>
	{#snippet top()}
		{#if !chosen}
			<!-- svelte-ignore a11y_autofocus -->
			<input
				type="search"
				bind:this={input}
				bind:value={query}
				placeholder="Find a tag…"
				aria-label="Find a tag"
				autocomplete="off"
				autofocus
				onkeydown={(e) => {
					if (e.key !== 'ArrowDown') return;
					e.preventDefault();
					body?.querySelector<HTMLElement>('[data-choice]')?.focus();
				}}
			/>
		{/if}
	{/snippet}
	{#snippet children(close)}
		<div bind:this={body}>
			{#if chosen}
				<p class="summary" data-confirm tabindex="-1">
					{#if changing === null}
						One of the tags no longer exists, so they can't be merged.
					{:else if changing.all}
						{noun(changing.all)}{changing.inTrash ? ` (${changing.inTrash} in Trash)` : ''} will get “{chosen.name}” in place of “{fromName}”, and “{fromName}” will be deleted.
					{:else}
						“{fromName}” is on no bookmarks, so it will just be deleted.
					{/if}
				</p>
				<p id="{id}-error" class="error" role="alert">{error}</p>
				<div class="actions">
					<button type="button" class="primary" disabled={busy} onclick={() => merge(close)}>Merge into “{chosen.name}”</button>
					<button type="button" onclick={chooseAgain}>Choose another tag</button>
				</div>
			{:else if groups.length}
				{#each groups as group, g (group.heading ?? 'found')}
					{#if group.heading}<h3 id="{id}-group-{g}" class="heading">{group.heading}</h3>{/if}
					<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
					<ul class="choices" aria-labelledby={group.heading ? `${id}-group-${g}` : undefined} aria-label={group.heading ? undefined : 'Tags found'} onkeydown={onListKey}>
						{#each group.tags as t (t.id)}
							{@const count = counts.get(t.id) ?? 0}
							<li>
								<button type="button" class="choice" data-choice onclick={() => choose(t)}>
									<TagIcon class="icon" />
									<span class="name">{t.name}</span>
									{#if count}<span class="count"><span class="visually-hidden">, </span>{noun(count)}</span>{/if}
								</button>
							</li>
						{/each}
					</ul>
				{/each}
			{:else}
				<p class="hint">No other tags match “{typed}”.</p>
			{/if}
		</div>
	{/snippet}
</Dialog>

<style>
	/* As in the tag chooser: a quiet heading with a faint line from it to the list's edge. */
	.heading {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--target);
		margin: 0;
		padding: 0 0 0 var(--space-2);
		font: inherit;
		font-size: var(--step--1);
		color: var(--text-2);
	}
	.heading::after {
		content: '';
		flex: 1;
		height: 1px;
		background: var(--line);
	}
	.choices {
		list-style: none;
		margin: 0;
		padding: 0;
		display: flex;
		flex-direction: column;
		gap: 1px;
	}
	.choice {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		min-height: var(--target);
		padding: 0 var(--space-2);
		border: none;
		border-radius: var(--radius);
		background: transparent;
		color: var(--text);
		font: inherit;
		text-align: start;
	}
	@media (hover: hover) {
		.choice:hover {
			background: var(--surface-2);
		}
	}
	.choice :global(.icon) {
		flex: none;
		color: var(--text-2);
	}
	.name {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.count {
		flex: none;
		color: var(--text-2);
		font-size: var(--step--1);
		font-variant-numeric: tabular-nums;
	}
	.summary {
		margin-top: 0;
	}
	.summary:focus {
		outline: none;
	}
	.actions {
		display: flex;
		gap: var(--space-2);
		flex-wrap: wrap;
	}
	.error:empty {
		display: none;
	}
</style>
