<script lang="ts">
	import { tick } from 'svelte';
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import { findTag, tagBookmarks, tagChoices, tagsOf, untagBookmarks } from '#lib/core/library.ts';
	import { cleanTagName } from '#lib/core/tags.ts';
	import type { BookmarkRecord } from '#lib/core/types.ts';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/**
	 * A bookmark's tags: each as a chip with a remove button, and a box that adds one (the WAI-ARIA combobox with a
	 * list). Clicking into the empty box lists the recent tags and, when there are many, all of them by name; typing lists
	 * every tag whose name holds the text, plus one to create it when no tag has that name. Up and Down move
	 * through them, Enter or a comma adds the one marked or what was typed (making the tag when it's new), Escape closes
	 * the list, and Backspace in the empty box removes the last tag. Each change saves at once.
	 */
	interface Props {
		/** The box's id. Its label must have the id `${id}-label`. */
		id: string;
		bookmark: BookmarkRecord;
		/** Called after a change is saved. */
		onsaved?: () => void;
	}

	let { id, bookmark, onsaved }: Props = $props();

	const lib = getLibrary();

	let query = $state('');
	let open = $state(false);
	/** The suggestion marked with Up and Down; -1 for none. */
	let active = $state(-1);
	let error = $state('');
	/** Said to screen readers after a tag is added or removed. */
	let announcement = $state('');
	let input: HTMLInputElement | undefined = $state();
	let list: HTMLElement | undefined = $state();

	const tags = $derived(tagsOf(lib.library, bookmark));
	const groups = $derived(tagChoices(lib.library, bookmark, query));
	/** The name to offer as a new tag, or '' when nothing is typed or a tag has that name. */
	const newName = $derived.by(() => {
		const clean = cleanTagName(query);
		return clean && !findTag(lib.library, clean) ? clean : '';
	});
	/** Every option's name in the order shown, across the groups; `active` counts through these. */
	const options = $derived([...groups.flatMap((g) => g.tags.map((t) => t.name)), ...(newName ? [newName] : [])]);
	/** Where each group's first option is in `options`. */
	const starts = $derived(groups.map((_, g) => groups.slice(0, g).reduce((n, group) => n + group.tags.length, 0)));
	const listShown = $derived(open && options.length > 0);

	async function add(name: string) {
		const clean = cleanTagName(name);
		if (!clean) return;
		const existing = findTag(lib.library, clean);
		try {
			await lib.apply((l, now) => tagBookmarks(l, [bookmark.id], clean, now));
			error = '';
			query = '';
			active = -1;
			announcement = `Tag ${existing?.name ?? clean} added.`;
			onsaved?.();
		} catch (e) {
			error = (e as Error).message;
		}
	}

	async function remove(tagId: string, name: string) {
		try {
			await lib.apply((l, now) => untagBookmarks(l, [bookmark.id], tagId, now));
			error = '';
			announcement = `Tag ${name} removed.`;
			onsaved?.();
		} catch (e) {
			error = (e as Error).message;
		}
	}

	/** Marks an option and scrolls it into view. */
	async function mark(i: number) {
		active = i;
		await tick();
		if (i >= 0) document.getElementById(`${id}-option-${i}`)?.scrollIntoView({ block: 'nearest' });
	}

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			if (!listShown) {
				open = true;
				void mark(e.key === 'ArrowDown' ? 0 : options.length - 1);
				return;
			}
			const step = e.key === 'ArrowDown' ? 1 : -1;
			const next = (active + step + options.length + 1) % (options.length + 1);
			void mark(next === options.length ? -1 : next);
		} else if (e.key === 'Enter' || e.key === ',') {
			const chosen = listShown && active >= 0 ? options[active] : undefined;
			if (!chosen && !cleanTagName(query)) return;
			e.preventDefault();
			void add(chosen ?? query);
		} else if (e.key === 'Escape') {
			if (!listShown) return;
			// Only the list closes: the edit pane or drawer around this stays open.
			e.preventDefault();
			e.stopPropagation();
			open = false;
			active = -1;
		} else if (e.key === 'Backspace' && query === '' && tags.length) {
			const last = tags[tags.length - 1]!;
			void remove(last.id, last.name);
		}
	}
</script>

{#snippet option(name: string, i: number, isNew = false)}
	<!-- Chosen with Enter in the box, which keeps focus. -->
	<!-- svelte-ignore a11y_click_events_have_key_events, a11y_interactive_supports_focus -->
	<div id="{id}-option-{i}" role="option" class={['option', i === active && 'active']} aria-selected={i === active} onclick={() => void add(name)}>
		{#if isNew}<Plus />Create tag “{name}”{:else}{name}{/if}
	</div>
{/snippet}

<div class="tags-field">
	{#if tags.length}
		<ul class="chips" aria-labelledby="{id}-label">
			{#each tags as t (t.id)}
				<li class="chip">
					<span class="name">{t.name}</span>
					<button
						type="button"
						class="remove"
						aria-label="Remove tag {t.name}"
						onclick={() => {
							void remove(t.id, t.name);
							input?.focus();
						}}><X /></button
					>
				</li>
			{/each}
		</ul>
	{/if}
	<div class="combo">
		<input
			{id}
			bind:this={input}
			bind:value={query}
			role="combobox"
			autocomplete="off"
			placeholder="Find or create a tag…"
			aria-autocomplete="list"
			aria-expanded={listShown}
			aria-controls="{id}-list"
			aria-activedescendant={listShown && active >= 0 ? `${id}-option-${active}` : undefined}
			aria-invalid={error ? 'true' : undefined}
			aria-describedby={error ? `${id}-error` : undefined}
			oninput={() => {
				open = true;
				active = -1;
				error = '';
				list?.scrollTo(0, 0);
			}}
			onfocus={() => (open = true)}
			onclick={() => (open = true)}
			onblur={() => {
				open = false;
				active = -1;
			}}
			{onkeydown}
		/>
		<!-- Kept in the page while closed, so aria-controls always names something. Pressing on it (its scrollbar and
		     headings too) leaves focus in the box, since losing it closes the list. -->
		<div
			id="{id}-list"
			bind:this={list}
			class="list"
			role="listbox"
			tabindex="-1"
			aria-label="Tags"
			hidden={!listShown}
			onmousedown={(e) => e.preventDefault()}
		>
			{#each groups as group, g (group.heading)}
				<div role={group.heading ? 'group' : 'presentation'} aria-labelledby={group.heading ? `${id}-group-${g}` : undefined}>
					{#if group.heading}<div id="{id}-group-{g}" class="heading" role="presentation">{group.heading}</div>{/if}
					{#each group.tags as t, i (t.id)}
						{@render option(t.name, starts[g]! + i)}
					{/each}
				</div>
			{/each}
			{#if newName}{@render option(newName, options.length - 1, true)}{/if}
		</div>
	</div>
	{#if error}
		<p id="{id}-error" class="error message" role="alert">{error}</p>
	{/if}
	<p class="visually-hidden" role="status">{announcement}</p>
</div>

<style>
	.chips {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
		list-style: none;
		margin: 0 0 var(--space-2);
		padding: 0;
	}
	.chip {
		display: inline-flex;
		align-items: center;
		max-width: 100%;
		min-height: var(--target);
		padding-inline-start: var(--space-3);
		border-radius: var(--radius);
		background: var(--surface-2);
		color: var(--text);
	}
	.name {
		min-width: 0;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.remove {
		width: var(--target);
		min-height: var(--target);
		padding: 0;
		border: none;
		background: none;
		color: var(--text-2);
	}
	@media (hover: hover) {
		.remove:hover {
			background: none;
			color: var(--text);
		}
	}
	.combo {
		position: relative;
	}
	.list {
		position: absolute;
		inset-inline: 0;
		top: calc(100% + var(--space-1));
		z-index: 2;
		/* Nine and a half rows (headings are a row too), with the top padding and border: a longer list ends in a cut-off
		   row, which shows that it scrolls. */
		max-height: calc(9.5 * var(--target) + var(--space-1) + 1px);
		overflow-y: auto;
		padding: var(--space-1);
		/* The shadow doesn't show on a dark page, so dark gets an edge instead. */
		border: 1px solid light-dark(transparent, var(--line));
		border-radius: var(--radius-float);
		background: var(--surface);
		box-shadow: var(--shadow-float);
	}
	.list[hidden] {
		display: none;
	}
	.heading {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--target);
		padding: 0 var(--space-3);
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
	/* Moving up to a group's first tag brings its heading back too. */
	.heading + .option {
		scroll-margin-top: calc(var(--target) + var(--space-1));
	}
	.option {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--target);
		padding: 0 var(--space-3);
		border-radius: var(--radius);
		cursor: pointer;
		overflow-wrap: anywhere;
	}
	.option.active {
		background: var(--surface-2);
	}
	@media (hover: hover) {
		.option:hover {
			background: var(--surface-2);
		}
	}
	.message {
		margin: var(--space-1) 0 0;
		font-size: var(--step--1);
	}
</style>
