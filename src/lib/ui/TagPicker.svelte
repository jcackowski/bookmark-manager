<script lang="ts">
	import { tagsOf } from '#lib/core/library.ts';
	import type { BookmarkRecord } from '#lib/core/types.ts';
	import { getLibrary } from '#lib/ui/library.svelte.ts';
	import TagChooser from '#lib/ui/TagChooser.svelte';

	/**
	 * A field showing a bookmark's tags as small labels; it opens the tag chooser, where they're put on and taken off.
	 * Focus comes back to the field when the chooser closes, and if anything changed the field is tinted for a moment:
	 * the chooser covered it while it changed.
	 */
	interface Props {
		/** The field's id. Its label must have the id `${id}-label`: the field is named by the label and the tags. */
		id: string;
		bookmark: BookmarkRecord;
		/** Shown in place of the tags while the field can't be used. */
		disabledText?: string;
		/** Called after each change is saved. */
		onsaved?: () => void;
	}

	let { id, bookmark, disabledText, onsaved }: Props = $props();

	const lib = getLibrary();

	/** The saved tint: how long it lasts, and the share of that before it starts to fade. */
	const TINT_MS = 1400;
	const TINT_HOLD = 0.57;

	let open = $state(false);
	let changed = false;
	let field: HTMLButtonElement | undefined = $state();

	const tags = $derived(tagsOf(lib.library, bookmark));
	const said = $derived(disabledText ?? (tags.length ? tags.map((t) => t.name).join(', ') : 'No tags'));

	function closed() {
		open = false;
		field?.focus();
		if (changed) tint();
		changed = false;
	}

	/** A script animation, so it still fades with reduced motion: nothing moves, and global.css would cut it short. */
	function tint() {
		const saved = { backgroundColor: 'color-mix(in srgb, var(--ok) 18%, var(--surface))', borderColor: 'var(--ok)' };
		// With no last keyframe, it fades to the field's own colors.
		field?.animate([{ ...saved, offset: 0 }, { ...saved, offset: TINT_HOLD, easing: 'ease' }], TINT_MS);
	}
</script>

<button
	type="button"
	{id}
	class="field"
	aria-haspopup="dialog"
	aria-labelledby="{id}-label {id}-value"
	disabled={!!disabledText}
	bind:this={field}
	onclick={() => (open = true)}
>
	<span class="visually-hidden" id="{id}-value">{said}</span>
	{#if disabledText || !tags.length}
		<span class="empty" aria-hidden="true">{said}</span>
	{:else}
		{#each tags as t (t.id)}<span class="tag" aria-hidden="true">{t.name}</span>{/each}
	{/if}
</button>

{#if open}
	<TagChooser
		{bookmark}
		onchange={() => {
			changed = true;
			onsaved?.();
		}}
		onclose={closed}
	/>
{/if}

<style>
	/* The field looks like the text inputs around it, holding the tags as labels like those on a bookmark row. The
	   labels sit as far from its sides as from its top and bottom, so `--pad` is the room above a row of them. */
	.field {
		--pad: calc((var(--target) - 2px - var(--space-6)) / 2);
		flex-wrap: wrap;
		justify-content: flex-start;
		gap: var(--space-1);
		width: 100%;
		/* Not global.css's .field, which spaces whole fields: the field around this one does that. */
		margin: 0;
		padding: var(--pad);
		text-align: start;
		font-weight: 400;
	}
	.field:disabled {
		cursor: default;
	}
	.field:disabled:hover {
		background: var(--surface);
	}
	/* Plain text lines up with the text in the inputs around it. */
	.empty {
		padding-inline: calc(var(--space-3) - var(--pad));
		color: var(--text-2);
	}
	.tag {
		max-width: 100%;
		min-height: var(--space-6);
		padding: 0 var(--space-2);
		border: 1px solid var(--line);
		border-radius: var(--radius);
		color: var(--text-2);
		font-size: var(--step--1);
		line-height: calc(var(--space-6) - 2px);
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
</style>
