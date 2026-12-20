<script lang="ts">
	import Plus from '@lucide/svelte/icons/plus';
	import X from '@lucide/svelte/icons/x';
	import { findTag, liveTags, recentTags, tagBookmarks, tagsOf, untagBookmarks } from '#lib/core/library.ts';
	import { cleanTagName, tagKey } from '#lib/core/tags.ts';
	import type { BookmarkRecord } from '#lib/core/types.ts';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/**
	 * A bookmark's tags: each as a chip with a remove button, and a box that adds one (the WAI-ARIA combobox with a
	 * list). Clicking into the empty box lists the most recently used tags; typing lists every tag whose name holds the
	 * text, plus one to create it when no tag has that name. Up and Down move through them, Enter or a comma adds the one marked or what
	 * was typed (making the tag when it's new), Escape closes the list, and Backspace in the empty box removes the last
	 * tag. Each change saves at once.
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
	/** How many recently used tags the empty box lists. */
	const RECENT = 8;

	let query = $state('');
	let open = $state(false);
	/** The suggestion marked with Up and Down; -1 for none. */
	let active = $state(-1);
	let error = $state('');
	/** Said to screen readers after a tag is added or removed. */
	let announcement = $state('');
	let input: HTMLInputElement | undefined = $state();

	const tags = $derived(tagsOf(lib.library, bookmark));
	type Option = { kind: 'tag'; name: string } | { kind: 'new'; name: string };
	const options = $derived.by((): Option[] => {
		const key = tagKey(query);
		const has = new Set(tags.map((t) => t.id));
		const found: Option[] = (key ? liveTags(lib.library).filter((t) => tagKey(t.name).includes(key)) : recentTags(lib.library))
			.filter((t) => !has.has(t.id))
			.slice(0, key ? undefined : RECENT)
			.map((t) => ({ kind: 'tag', name: t.name }));
		const clean = cleanTagName(query);
		if (clean && !findTag(lib.library, clean)) found.push({ kind: 'new', name: clean });
		return found;
	});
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

	function onkeydown(e: KeyboardEvent) {
		if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
			e.preventDefault();
			if (!listShown) {
				open = true;
				active = e.key === 'ArrowDown' ? 0 : options.length - 1;
				return;
			}
			const step = e.key === 'ArrowDown' ? 1 : -1;
			active = (active + step + options.length + 1) % (options.length + 1);
			if (active === options.length) active = -1;
		} else if (e.key === 'Enter' || e.key === ',') {
			const chosen = listShown && active >= 0 ? options[active] : undefined;
			if (!chosen && !cleanTagName(query)) return;
			e.preventDefault();
			void add(chosen?.name ?? query);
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
			placeholder="Add a tag…"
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
			}}
			onfocus={() => (open = true)}
			onclick={() => (open = true)}
			onblur={() => {
				open = false;
				active = -1;
			}}
			{onkeydown}
		/>
		<!-- Kept in the page while closed, so aria-controls always names something. -->
		<ul id="{id}-list" class="list" role="listbox" aria-label={query ? 'Tags' : 'Recent tags'} hidden={!listShown}>
			{#each options as option, i (option.kind + option.name)}
				<!-- Chosen with Enter in the box; the box keeps focus, so a click mustn't take it. -->
				<!-- svelte-ignore a11y_click_events_have_key_events -->
				<li
					id="{id}-option-{i}"
					role="option"
					class={['option', i === active && 'active']}
					aria-selected={i === active}
					onpointerdown={(e) => e.preventDefault()}
					onclick={() => void add(option.name)}
				>
					{#if option.kind === 'new'}<Plus />Create tag “{option.name}”{:else}{option.name}{/if}
				</li>
			{/each}
		</ul>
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
		/* Eight options exactly (the recent tags) with the padding and border; more scroll. */
		max-height: calc(8 * var(--target) + 2 * var(--space-1) + 2px);
		overflow-y: auto;
		list-style: none;
		margin: 0;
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
