<script lang="ts">
	import Inbox from '@lucide/svelte/icons/inbox';
	import { fitPath, folderNames, type Library } from '#lib/core/library.ts';
	import { UNSORTED_ID } from '#lib/core/types.ts';
	import FolderChooser from '#lib/ui/FolderChooser.svelte';
	import FolderMark from '#lib/ui/FolderMark.svelte';
	import { rememberFolder } from '#lib/ui/recent-folders.ts';

	/**
	 * A field showing the chosen folder; it opens the folder chooser, where clicking a folder chooses it. Focus comes
	 * back to the field when the chooser closes, and once the new folder is saved the field is tinted for a moment: the
	 * chooser covered it while it changed. A path too long for the field loses its outer folders first, so the folder's
	 * own name shows.
	 */
	interface Props {
		/** The field's id. Its label must have the id `${id}-label`: the field is named by the label and the folder. */
		id: string;
		library: Library;
		/** The chosen folder's id. */
		value: string;
		/** Saves the folder chosen; true once it's saved. */
		onchange: (id: string) => Promise<boolean>;
	}

	let { id, library, value, onchange }: Props = $props();

	/** The saved tint: how long it lasts, and the share of that before it starts to fade. */
	const TINT_MS = 1400;
	const TINT_HOLD = 0.57;

	let open = $state(false);
	let field: HTMLButtonElement | undefined = $state();

	/** The folder chosen in the open chooser, and its save. */
	let chosen: { id: string; saved: Promise<boolean> } | null = null;

	const names = $derived(folderNames(library, value));
	const path = $derived(names.join(' / '));
	/** The room for the path, and the font it's in, once the web font has loaded. */
	let room = $state(0);
	let font = $state('');
	const pen = document.createElement('canvas').getContext('2d');
	const shown = $derived.by(() => {
		if (!pen || !room || !font) return path;
		pen.font = font;
		return fitPath(names, (text) => pen.measureText(text).width <= room);
	});

	function watchFont(node: HTMLElement) {
		const read = () => (font = getComputedStyle(node).font);
		void document.fonts.ready.then(read);
	}

	async function closed() {
		const choice = chosen;
		chosen = null;
		open = false;
		field?.focus();
		// Another bookmark may have taken this one's place while it saved.
		if (choice && (await choice.saved) && choice.id === value) tint();
	}

	/** A script animation, so it still fades with reduced motion: nothing moves, and global.css would cut it short. */
	export function tint() {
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
	aria-labelledby="{id}-label {id}-path"
	bind:this={field}
	onclick={() => (open = true)}
>
	{#if value === UNSORTED_ID}<Inbox />{:else}<FolderMark icon={library.folders.get(value)?.icon ?? null} />{/if}
	<span class="path" title={path} bind:clientWidth={room} {@attach watchFont}>{shown}</span>
	<!-- Names the field, with the whole path. -->
	<span id="{id}-path" hidden>{path}</span>
</button>

{#if open}
	<FolderChooser
		title="Choose a folder"
		{library}
		kind="bookmark"
		{value}
		onchoose={(into) => {
			if (!into || into === value) return;
			chosen = { id: into, saved: onchange(into) };
			void chosen.saved.then((ok) => ok && rememberFolder(into));
		}}
		onclose={closed}
	/>
{/if}

<style>
	/* The field looks like the text inputs around it, with the folder's icon. No chevron: it opens a dialog, not a list. */
	.field {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: 100%;
		padding: 0 var(--space-3);
		text-align: start;
		font-weight: 400;
	}
	.field > :global(svg) {
		flex: none;
		color: var(--text-2);
	}
	.path {
		flex: 1;
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
</style>
