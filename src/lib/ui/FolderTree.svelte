<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import FolderIcon from '@lucide/svelte/icons/folder';
	import Inbox from '@lucide/svelte/icons/inbox';
	import type { SvelteSet } from 'svelte/reactivity';
	import { bookmarksIn, childFolders, type Library } from '#lib/core/library.ts';
	import { UNSORTED_ID, type FolderRecord } from '#lib/core/types.ts';

	/**
	 * The folders as a tree (the WAI-ARIA tree pattern): one tab stop, arrow keys to move, Right and Left to open and
	 * close, Home and End. Moving selects the folder (`onselect`); Enter or a click also opens it (`onactivate`), which
	 * the one-pane layout uses to show the folder's bookmarks.
	 */
	let {
		library,
		selected,
		expanded,
		onselect,
		onactivate
	}: {
		library: Library;
		selected: string;
		/** The open folders. Owned by the caller, so they stay open while the tree is hidden in the one-pane layout. */
		expanded: SvelteSet<string>;
		onselect: (id: string) => void;
		onactivate: (id: string) => void;
	} = $props();
	let tree: HTMLUListElement | undefined = $state();

	interface Row {
		folder: FolderRecord;
		depth: number;
		parentId: string | null;
		hasChildren: boolean;
		count: number;
	}

	/** The folders that can be seen, in order: every top-level folder, and the folders inside open ones. */
	const rows = $derived.by(() => {
		const out: Row[] = [];
		const visit = (parentId: string | null, depth: number) => {
			for (const folder of childFolders(library, parentId)) {
				const hasChildren = childFolders(library, folder.id).length > 0;
				out.push({ folder, depth, parentId, hasChildren, count: bookmarksIn(library, folder.id).length });
				if (hasChildren && expanded.has(folder.id)) visit(folder.id, depth + 1);
			}
		};
		visit(null, 1);
		return out;
	});

	/** The folder that takes the tab stop: the selected one when it can be seen, else the first. */
	const focusable = $derived(rows.some((r) => r.folder.id === selected) ? selected : rows[0]?.folder.id);

	function focusRow(id: string) {
		onselect(id);
		queueMicrotask(() => tree?.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus());
	}

	function onkeydown(e: KeyboardEvent, row: Row, index: number) {
		const id = row.folder.id;
		/** The folder at a visible position; undefined past either end. */
		const at = (i: number) => rows[i]?.folder.id;
		let target: string | undefined;
		switch (e.key) {
			case 'ArrowDown':
				target = at(index + 1);
				break;
			case 'ArrowUp':
				target = at(index - 1);
				break;
			case 'Home':
				target = at(0);
				break;
			case 'End':
				target = at(rows.length - 1);
				break;
			case 'ArrowRight':
				if (row.hasChildren && !expanded.has(id)) expanded.add(id);
				else if (row.hasChildren) target = at(index + 1);
				break;
			case 'ArrowLeft':
				if (row.hasChildren && expanded.has(id)) expanded.delete(id);
				else if (row.parentId) target = row.parentId;
				break;
			case 'Enter':
			case ' ':
				onactivate(id);
				break;
			default:
				return;
		}
		e.preventDefault();
		if (target) focusRow(target);
	}

	function toggle(e: MouseEvent, id: string) {
		e.stopPropagation();
		if (expanded.has(id)) expanded.delete(id);
		else expanded.add(id);
	}
</script>

<ul class="tree" role="tree" aria-label="Folders" bind:this={tree}>
	{#each rows as row, i (row.folder.id)}
		<li
			role="treeitem"
			data-id={row.folder.id}
			aria-level={row.depth}
			aria-selected={row.folder.id === selected}
			aria-expanded={row.hasChildren ? expanded.has(row.folder.id) : undefined}
			tabindex={row.folder.id === focusable ? 0 : -1}
			style:--depth={row.depth - 1}
			onkeydown={(e) => onkeydown(e, row, i)}
			onclick={() => {
				onselect(row.folder.id);
				onactivate(row.folder.id);
			}}
		>
			{#if row.hasChildren}
				<!-- Clicking the arrow opens or closes the folder; keyboard users use Right and Left. -->
				<span class="twisty" aria-hidden="true" onclick={(e) => toggle(e, row.folder.id)}><ChevronRight /></span>
			{:else}
				<span class="twisty" aria-hidden="true"></span>
			{/if}
			{#if row.folder.id === UNSORTED_ID}<Inbox class="icon" />{:else}<FolderIcon class="icon" />{/if}
			<span class="name">{row.folder.name}</span>
			<span class="count"><span class="visually-hidden">, </span>{row.count}<span class="visually-hidden"> {row.count === 1 ? 'bookmark' : 'bookmarks'}</span></span>
		</li>
	{/each}
</ul>

<style>
	.tree {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--target);
		padding: 0 var(--space-3) 0 calc(var(--space-1) + var(--depth) * var(--icon));
		border-radius: var(--radius);
		cursor: pointer;
		outline-offset: -2px;
	}
	li:hover {
		background: var(--surface-2);
	}
	li[aria-selected='true'] {
		background: var(--surface-2);
		box-shadow: inset 3px 0 0 var(--accent);
		font-weight: 600;
	}
	.twisty {
		display: inline-grid;
		place-items: center;
		width: var(--icon);
		height: var(--target);
		margin-right: calc(-1 * var(--space-1));
		flex: none;
		color: var(--text-2);
	}
	.twisty :global(svg) {
		width: 1rem;
		height: 1rem;
		transition: transform 120ms var(--ease-out);
	}
	li[aria-expanded='true'] > .twisty :global(svg) {
		transform: rotate(90deg);
	}
	li :global(.icon) {
		color: var(--text-2);
	}
	li[aria-selected='true'] :global(.icon) {
		color: var(--text);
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
</style>
