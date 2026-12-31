<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import FolderPlus from '@lucide/svelte/icons/folder-plus';
	import Folders from '@lucide/svelte/icons/folders';
	import Inbox from '@lucide/svelte/icons/inbox';
	import { tick, untrack, type Snippet } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { addFolder, folderNames, folderOptions, folderPath, liveFolder, treeFolders, type Library } from '#lib/core/library.ts';
	import { UNSORTED_ID } from '#lib/core/types.ts';
	import { pickerFolderActions } from '#lib/ui/actions.ts';
	import FolderDialog from '#lib/ui/FolderDialog.svelte';
	import FolderMark from '#lib/ui/FolderMark.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';
	import Menu from '#lib/ui/Menu.svelte';
	import { MenuState } from '#lib/ui/menu.svelte.ts';
	import { menuTrigger } from '#lib/ui/menu-trigger.ts';
	import type { Anchor } from '#lib/ui/place.ts';

	/**
	 * A list to choose a folder from: a filter box and a tree like the sidebar's, for where a bookmark goes (Unsorted
	 * first) or where folders move to ("Top level" first, without the folders being moved or anything inside them).
	 * A click on a closed folder with folders inside opens it, and a click on any other chooses it, except that the
	 * ticked one closes again. The chevron at a folder's end opens or closes it without choosing, and shows which a click
	 * does: down opens, up chooses. Enter or Space chooses straight away. The tree is the WAI-ARIA tree pattern: Up and
	 * Down, Home and End, Right and Left to open and close. Typing in the filter lists the folders whose paths match, flat, then a row
	 * that makes a top-level folder of that name; Enter there takes the first match, or makes the folder when nothing
	 * matches. Each folder has a menu (New folder inside…) from right-click, a long press or Shift+F10. A folder
	 * made here is chosen at once. `recent` folders come first, in a list of their own.
	 * `frame` places the two parts, the filter box (with any error) and the list, so a dialog can keep the box in its
	 * header. Where the box stays put over the list, `--under-filter` is the room it takes.
	 */
	interface Props {
		library: Library;
		/** 'bookmark' lists Unsorted and the folders; 'folder' lists "Top level" and the folders `moving` may go into. */
		kind: 'bookmark' | 'folder';
		/** The folders being moved, left out with everything inside them. */
		moving?: readonly string[];
		/** Where they are now, ticked: a folder's id, null for the top level, undefined when there's no one place. */
		value?: string | null;
		/** Folders to list again above the tree, under "Recently used". */
		recent?: readonly string[];
		/** The filter box takes focus as it's shown in a dialog. */
		autofocus?: boolean;
		/** Called with the folder chosen (null for the top level). What it throws shows as an error. */
		onchoose: (into: string | null) => void | Promise<void>;
		/** Called once `onchoose` has worked. */
		onchosen?: () => void;
		frame: Snippet<[filter: Snippet, list: Snippet]>;
	}

	let { library, kind, moving = [], value, recent = [], autofocus = false, onchoose, onchosen, frame }: Props = $props();

	const lib = getLibrary();
	/** The menus of these folders. They open here, since in a modal dialog everything outside it is inert. */
	const menu = new MenuState();
	const id = $props.id();
	/** The id of the "Top level" row. */
	const TOP = '';

	interface Row {
		id: string;
		/** The folder's name, or its whole path while filtering. */
		name: string;
		depth: number;
		parentId: string | null;
		hasChildren: boolean;
	}

	let filter = $state('');
	let error = $state('');
	/** The row that takes the tree's tab stop. */
	let active = $state(untrack(() => (value === null ? TOP : (value ?? ''))));
	let body: HTMLDivElement | undefined = $state();
	let filterInput: HTMLInputElement | undefined = $state();
	/** A choice is being saved, so another click or Enter does nothing. */
	let choosing = false;
	const expanded = new SvelteSet<string>();
	/** The folder a new folder is being made inside, with the New folder dialog open, and the folder it made. */
	let newInside = $state<string | null>(null);
	let made: string | null = null;

	const chosen = $derived(value === null ? TOP : value);
	const typed = $derived(filter.trim());
	const filtering = $derived(typed !== '');

	const placeable = (folderId: string) => !moving.includes(folderId);
	const children = (parentId: string | null) => treeFolders(library, parentId).filter((f) => placeable(f.id));

	const rows = $derived.by((): Row[] => {
		if (filtering) {
			const words = typed.toLowerCase().split(/\s+/);
			const except = kind === 'folder' ? [UNSORTED_ID, ...moving] : [];
			return folderOptions(library, except)
				.filter((o) => words.every((w) => o.label.toLowerCase().includes(w)))
				.map((o) => ({ id: o.id, name: o.label, depth: 1, parentId: null, hasChildren: false }));
		}
		const out: Row[] =
			kind === 'folder'
				? [{ id: TOP, name: 'Top level', depth: 1, parentId: null, hasChildren: false }]
				: [{ id: UNSORTED_ID, name: 'Unsorted', depth: 1, parentId: null, hasChildren: false }];
		const visit = (parentId: string | null, depth: number) => {
			for (const f of children(parentId)) {
				const hasChildren = children(f.id).length > 0;
				out.push({ id: f.id, name: f.name, depth, parentId, hasChildren });
				if (hasChildren && expanded.has(f.id)) visit(f.id, depth + 1);
			}
		};
		visit(null, 1);
		return out;
	});

	/** The recent folders, each with the name of the folder it's in: two folders can have the same name. */
	const recentRows = $derived(filtering ? [] : recent.filter((folderId) => liveFolder(library, folderId)).map((folderId) => ({ id: folderId, name: library.folders.get(folderId)?.name ?? '', inside: folderNames(library, folderId).at(-2) })));

	/** The row with the tab stop: the active one while it's in the list, else the ticked one, else the first. */
	const focusable = $derived(rows.find((r) => r.id === active)?.id ?? rows.find((r) => r.id === chosen)?.id ?? rows[0]?.id);

	// Open the folders around the ticked one, so it can be seen.
	untrack(() => {
		let f = value ? library.folders.get(value) : undefined;
		while (f?.parentId) {
			expanded.add(f.parentId);
			f = library.folders.get(f.parentId);
		}
	});

	/** Scrolls the ticked folder into view when the list opens. */
	function revealChosen(node: HTMLElement) {
		void tick().then(() => node.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' }));
	}

	/** Chooses the folder `pick` resolves to, one choice at a time, showing what goes wrong. */
	async function chooseFrom(pick: () => string | Promise<string>) {
		if (choosing) return;
		choosing = true;
		error = '';
		try {
			const rowId = await pick();
			await onchoose(rowId === TOP ? null : rowId);
		} catch (e) {
			error = (e as Error).message;
			return;
		} finally {
			choosing = false;
		}
		onchosen?.();
	}

	const choose = (rowId: string) => chooseFrom(() => rowId);

	/** Makes a top-level folder named as typed, and chooses it. */
	const create = () =>
		chooseFrom(async () => {
			const name = typed;
			let newId = '';
			await lib.apply((l, now, nextId) => addFolder(l, { name, parentId: null }, now, (newId = nextId())));
			return newId;
		});

	function folderMenu(folderId: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) {
		const f = liveFolder(library, folderId);
		const items = f ? pickerFolderActions(f, { newFolder: (parentId) => (newInside = parentId) }) : [];
		if (items.length) menu.open({ label: `Actions for ${f!.name}`, items, at, trigger, keyboard });
	}

	export function focusFilter() {
		filterInput?.focus();
	}

	function focusRow(rowId: string | undefined) {
		if (rowId === undefined) return;
		active = rowId;
		void tick().then(() => body?.querySelector<HTMLElement>(`[role="treeitem"][data-id="${rowId}"]`)?.focus());
	}

	const recentButtons = () => [...(body?.querySelectorAll<HTMLElement>('.recent') ?? [])];

	/** Up and Down go through the recent folders, on from the filter box and on to the tree. */
	function onRecentKey(e: KeyboardEvent, index: number) {
		if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
		e.preventDefault();
		const next = index + (e.key === 'ArrowDown' ? 1 : -1);
		if (next < 0) focusFilter();
		else if (next === recentRows.length) focusRow(rows[0]?.id);
		else recentButtons()[next]?.focus();
	}

	function onFilterKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			if (recentRows.length) recentButtons()[0]?.focus();
			else focusRow(focusable);
		} else if (e.key === 'Enter') {
			// Enter while filtering takes the first match, or makes the folder when nothing matches.
			e.preventDefault();
			if (!filtering) return;
			if (rows[0]) void choose(rows[0].id);
			else void create();
		}
	}

	function onRowKey(e: KeyboardEvent, row: Row, index: number) {
		const at = (i: number) => rows[i]?.id;
		switch (e.key) {
			case 'ArrowDown':
				if (index === rows.length - 1) body?.querySelector<HTMLElement>('.create')?.focus();
				else focusRow(at(index + 1));
				break;
			case 'ArrowUp':
				if (index === 0) (recentButtons().at(-1) ?? filterInput)?.focus();
				else focusRow(at(index - 1));
				break;
			case 'Home':
				focusRow(at(0));
				break;
			case 'End':
				focusRow(at(rows.length - 1));
				break;
			case 'ArrowRight':
				if (row.hasChildren && !expanded.has(row.id)) expanded.add(row.id);
				else if (row.hasChildren) focusRow(at(index + 1));
				break;
			case 'ArrowLeft':
				if (row.hasChildren && expanded.has(row.id)) expanded.delete(row.id);
				else if (row.parentId) focusRow(row.parentId);
				break;
			case 'Enter':
			case ' ':
				void choose(row.id);
				break;
			default:
				return;
		}
		e.preventDefault();
	}

	function toggle(folderId: string) {
		active = folderId;
		if (expanded.has(folderId)) expanded.delete(folderId);
		else expanded.add(folderId);
	}

	/** The folder the last click on a row opened or closed: the second click of a double-click on it does nothing more. */
	let justToggled: string | null = null;

	function onRowClick(e: MouseEvent, row: Row) {
		if (e.detail === 2 && justToggled === row.id) return;
		justToggled = null;
		if (row.hasChildren && (!expanded.has(row.id) || row.id === chosen)) {
			justToggled = row.id;
			toggle(row.id);
		} else void choose(row.id);
	}
</script>

{@render frame(filterBox, list)}

{#snippet filterBox()}
	<!-- svelte-ignore a11y_autofocus -->
	<input
		type="search"
		bind:this={filterInput}
		bind:value={filter}
		placeholder="Find or create a folder…"
		aria-label="Find or create a folder"
		aria-describedby="{id}-error"
		autocomplete="off"
		{autofocus}
		onkeydown={onFilterKey}
	/>
	<p id="{id}-error" class="error" role="alert">{error}</p>
{/snippet}
{#snippet list()}
	<div bind:this={body}>
		<div class="list" {@attach revealChosen}>
			{#if recentRows.length}
				<h3 id="{id}-recent" class="heading">Recently used</h3>
				<ul class="rows" aria-labelledby="{id}-recent">
					{#each recentRows as row, i (row.id)}
						<li>
							<button type="button" class="recent" onclick={() => void choose(row.id)} onkeydown={(e) => onRecentKey(e, i)}>
								<FolderMark icon={library.folders.get(row.id)?.icon ?? null} />
								<span class="name" title={folderPath(library, row.id)}>{row.name}{#if row.inside}<span class="inside">{` in ${row.inside}`}</span>{/if}</span>
							</button>
						</li>
					{/each}
				</ul>
				<h3 class="heading">All folders</h3>
			{/if}
			{#if rows.length}
				<ul class="rows" role="tree" aria-label="Folders">
					{#each rows as row, i (row.id)}
						{@const menuable = row.id !== TOP && row.id !== UNSORTED_ID}
						<li
							role="treeitem"
							data-id={row.id}
							aria-level={row.depth}
							aria-selected={row.id === chosen}
							aria-expanded={row.hasChildren ? expanded.has(row.id) : undefined}
							tabindex={row.id === focusable ? 0 : -1}
							data-touch-focus={row.id === focusable ? '' : undefined}
							aria-haspopup={menuable ? 'menu' : undefined}
							aria-keyshortcuts={menuable ? 'Shift+F10' : undefined}
							style:--depth={row.depth - 1}
							onclick={(e) => onRowClick(e, row)}
							onkeydown={(e) => onRowKey(e, row, i)}
							{@attach menuable && menuTrigger((at, keyboard, el) => folderMenu(row.id, at, el, keyboard))}
						>
							{#if row.id === UNSORTED_ID}<Inbox class="icon" />{:else if row.id === TOP}<Folders class="icon" />{:else}<FolderMark icon={library.folders.get(row.id)?.icon ?? null} />{/if}
							<span class="name" title={row.name}>{row.name}</span>
							{#if row.id === chosen}
								<Check class="check" />
							{/if}
							{#if row.hasChildren}
								<!-- Clicking the chevron opens or closes the folder; keyboard users use Right and Left. -->
								<span
									class="chevron"
									aria-hidden="true"
									onclick={(e) => {
										e.stopPropagation();
										justToggled = null;
										toggle(row.id);
									}}><ChevronDown /></span
								>
							{:else if !filtering}
								<span class="chevron" aria-hidden="true"></span>
							{/if}
						</li>
					{/each}
				</ul>
			{/if}
			{#if filtering}
				<!-- Makes a top-level folder of what was typed; after any matches, so Enter on a match doesn't make a copy. -->
				<button
					type="button"
					class="create"
					onclick={() => void create()}
					onkeydown={(e) => {
						if (e.key !== 'ArrowUp') return;
						e.preventDefault();
						if (rows.length) focusRow(rows[rows.length - 1]!.id);
						else focusFilter();
					}}><FolderPlus />New folder "{typed}"</button
				>
			{/if}
		</div>
	</div>
	{#if menu.current}
		<Menu {...menu.current} onclose={(returnFocus, ring) => menu.close(returnFocus, ring)} />
	{/if}
	{#if newInside}
		<FolderDialog
			parentId={newInside}
			ondone={(id) => (made = id)}
			onclose={() => {
				newInside = null;
				if (made) void choose(made);
				else focusFilter();
				made = null;
			}}
		/>
	{/if}
{/snippet}

<style>
	/* The list is as tall as its folders: the dialog scrolls, not the list. */
	.list {
		display: flex;
		flex-direction: column;
		gap: 1px;
	}
	/* The rows follow the sidebar's tree: 1px apart, indented by depth, the ticked one shaded. */
	.rows {
		display: flex;
		flex-direction: column;
		gap: 1px;
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li[role='treeitem'] {
		position: relative;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--target);
		padding: 0 var(--space-3) 0 calc(var(--space-2) + var(--depth) * var(--icon));
		border-radius: var(--radius);
		cursor: pointer;
		scroll-margin-top: var(--under-filter, 0px);
		outline-offset: -2px;
		user-select: none;
	}
	/* A faint line down from each folder around this one, from the middle of its icon, over the 1px between rows. */
	li[role='treeitem']::before {
		content: '';
		position: absolute;
		top: -1px;
		bottom: 0;
		left: calc(var(--space-2) + var(--icon) / 2);
		width: calc(var(--depth) * var(--icon));
		background: repeating-linear-gradient(to right, var(--line) 0 1px, transparent 1px var(--icon));
		pointer-events: none;
	}
	/* Inside the focus ring, not across it. */
	li[role='treeitem']:focus-visible::before {
		top: 2px;
		bottom: 2px;
	}
	@media (hover: hover) {
		li[role='treeitem']:hover {
			background: var(--surface-2);
		}
	}
	li[aria-selected='true'] {
		background: var(--surface-2);
	}
	li :global(.icon) {
		flex: none;
		color: var(--text-2);
	}
	li[aria-selected='true'] :global(.icon) {
		color: var(--text);
	}
	.name {
		flex: 1;
		min-width: 0;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	li :global(.check) {
		flex: none;
		color: var(--ok);
	}
	/* At the row's end, a full target wide and away from the name, since a click elsewhere can choose the folder. */
	.chevron {
		display: inline-grid;
		place-items: center;
		width: var(--target);
		height: var(--target);
		margin-right: calc(-1 * var(--space-3));
		flex: none;
		color: var(--text-2);
	}
	.chevron :global(svg) {
		transition: transform 120ms var(--ease-out);
	}
	li[aria-expanded='true'] > .chevron :global(svg) {
		transform: rotate(180deg);
	}
	@media (hover: hover) {
		.chevron:hover {
			color: var(--text);
		}
	}
	/* As in the tag chooser: a quiet heading with a faint line from it to the list's edge. */
	.heading {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		min-height: var(--target);
		margin: 0;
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
	.inside {
		color: var(--text-2);
		font-size: var(--step--1);
	}
	/* A recent folder, and the row that makes a folder of what was typed: quiet, like tree rows. */
	.recent,
	.create {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		justify-content: flex-start;
		min-height: var(--target);
		padding: 0 var(--space-3) 0 var(--space-2);
		border: none;
		background: transparent;
		color: var(--text);
		font-weight: 400;
		text-align: start;
		outline-offset: -2px;
		scroll-margin-top: var(--under-filter, 0px);
	}
	.recent {
		width: 100%;
	}
	.recent > :global(svg),
	.create :global(svg) {
		flex: none;
		color: var(--text-2);
	}
	@media (hover: hover) {
		.recent:hover,
		.create:hover {
			background: var(--surface-2);
		}
	}
	@media (pointer: coarse) {
		li {
			-webkit-touch-callout: none;
		}
	}
	.error {
		margin: var(--space-2) 0 0;
	}
	.error:empty {
		display: none;
	}
</style>
