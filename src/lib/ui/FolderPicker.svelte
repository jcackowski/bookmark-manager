<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import FolderIcon from '@lucide/svelte/icons/folder';
	import FolderPlus from '@lucide/svelte/icons/folder-plus';
	import Inbox from '@lucide/svelte/icons/inbox';
	import { tick } from 'svelte';
	import { SvelteSet } from 'svelte/reactivity';
	import { addFolder, bookmarksIn, folderOptions, folderPath, liveFolder, treeFolders, type Library } from '#lib/core/library.ts';
	import { UNSORTED_ID } from '#lib/core/types.ts';
	import { pickerFolderActions } from '#lib/ui/actions.ts';
	import FolderDialog from '#lib/ui/FolderDialog.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';
	import { getMenu } from '#lib/ui/menu.svelte.ts';
	import { menuTrigger } from '#lib/ui/menu-trigger.ts';
	import { place, type Anchor } from '#lib/ui/place.ts';
	import Tip from '#lib/ui/Tip.svelte';
	import { getToast } from '#lib/ui/toast.svelte.ts';

	/**
	 * Picks a folder from a tree like the sidebar's: a field showing the chosen folder opens a popover with a filter box
	 * and the folders, Unsorted first. Clicking a folder (or Enter or Space on it) chooses it and closes the popover.
	 * The tree is the WAI-ARIA tree pattern: Up and Down, Home and End, Right and Left to open and close. Typing in the
	 * filter lists the folders whose paths match, flat, then a row that makes a top-level folder of that name; Enter
	 * there takes the first match, or makes the folder when nothing matches. Each folder has a menu (New folder
	 * inside…) from its "…", right-click, a long press or Shift+F10. A folder made here takes the bookmark at once.
	 * Escape closes, and focus goes back to the field.
	 */
	interface Props {
		/** The field's id. Its label must have the id `${id}-label`: the field is named by the label and the folder. */
		id: string;
		library: Library;
		/** The chosen folder's id. */
		value: string;
		onchange: (id: string) => void;
	}

	let { id, library, value, onchange }: Props = $props();

	const lib = getLibrary();
	const menu = getMenu();
	const toasts = getToast();

	interface Row {
		id: string;
		/** The folder's name, or its whole path while filtering. */
		name: string;
		depth: number;
		parentId: string | null;
		hasChildren: boolean;
		count: number;
	}

	let open = $state(false);
	let filter = $state('');
	/** The row that takes the tree's tab stop. */
	let active = $state('');
	let field: HTMLButtonElement | undefined = $state();
	let popover: HTMLDivElement | undefined = $state();
	const expanded = new SvelteSet<string>();
	/** The folder a new folder is being made inside, with the New folder dialog open. */
	let newInside = $state<string | null>(null);

	const label = $derived(folderPath(library, value));
	const typed = $derived(filter.trim());
	const filtering = $derived(typed !== '');
	/** The folder whose menu is open, from the menu's trigger. */
	const menuFor = $derived(menu.current?.trigger.closest('.picker') ? (menu.current.trigger.dataset.id ?? null) : null);

	const rows = $derived.by((): Row[] => {
		const count = (folderId: string) => bookmarksIn(library, folderId).length;
		if (filtering) {
			const words = filter.trim().toLowerCase().split(/\s+/);
			return folderOptions(library)
				.filter((o) => words.every((w) => o.label.toLowerCase().includes(w)))
				.map((o) => ({ id: o.id, name: o.label, depth: 1, parentId: null, hasChildren: false, count: count(o.id) }));
		}
		const out: Row[] = [{ id: UNSORTED_ID, name: 'Unsorted', depth: 1, parentId: null, hasChildren: false, count: count(UNSORTED_ID) }];
		const visit = (parentId: string | null, depth: number) => {
			for (const f of treeFolders(library, parentId)) {
				const hasChildren = treeFolders(library, f.id).length > 0;
				out.push({ id: f.id, name: f.name, depth, parentId, hasChildren, count: count(f.id) });
				if (hasChildren && expanded.has(f.id)) visit(f.id, depth + 1);
			}
		};
		visit(null, 1);
		return out;
	});

	/** The row with the tab stop: the active one while it's in the list, else the chosen folder, else the first. */
	const focusable = $derived(rows.find((r) => r.id === active)?.id ?? rows.find((r) => r.id === value)?.id ?? rows[0]?.id);

	async function show() {
		// Open the folders around the chosen one, so it can be seen.
		let f = library.folders.get(value);
		while (f?.parentId) {
			expanded.add(f.parentId);
			f = library.folders.get(f.parentId);
		}
		filter = '';
		active = value;
		open = true;
		await tick();
		popover?.querySelector<HTMLInputElement>('input')?.focus();
	}

	function close(returnFocus: boolean) {
		open = false;
		if (returnFocus) field?.focus();
	}

	function choose(folderId: string) {
		close(true);
		if (folderId !== value) onchange(folderId);
	}

	/** Makes a top-level folder named as typed, and puts the bookmark in it. */
	async function create() {
		const name = typed;
		let made = '';
		try {
			await lib.apply((l, now, newId) => addFolder(l, { name, parentId: null }, now, (made = newId())));
		} catch (e) {
			toasts.show((e as Error).message);
			return;
		}
		choose(made);
	}

	function folderMenu(folderId: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) {
		const f = liveFolder(library, folderId);
		const items = f ? pickerFolderActions(f, { newFolder: (parentId) => openNewFolder(parentId) }) : [];
		if (items.length) menu.open({ label: `Actions for ${f!.name}`, items, at, trigger, keyboard });
	}

	/** Closes the picker for the New folder dialog, which makes the folder inside `parentId`. */
	function openNewFolder(parentId: string) {
		close(false);
		newInside = parentId;
	}

	/** Shows the popover in the top layer, as wide as the field, below it or above when there's no room below. */
	function placed(node: HTMLDivElement) {
		node.showPopover();
		const rect = field!.getBoundingClientRect();
		node.style.width = `${Math.max(rect.width, 256)}px`;
		const view = { width: document.documentElement.clientWidth, height: document.documentElement.clientHeight };
		const p = place({ width: node.offsetWidth, height: node.offsetHeight }, { kind: 'below', rect }, view);
		node.style.left = `${p.left}px`;
		node.style.top = `${p.top}px`;
	}

	/**
	 * It closes on a press outside it, the field and a folder's menu, a scroll outside it, a resize, or the window
	 * losing focus.
	 */
	function dismissals(node: HTMLDivElement) {
		const outside = (e: Event) =>
			e.target instanceof Node && !node.contains(e.target) && !field?.contains(e.target) && !(e.target instanceof Element && e.target.closest('[role="menu"]'));
		const onpointerdown = (e: PointerEvent) => outside(e) && close(false);
		const onscroll = (e: Event) => outside(e) && close(false);
		const onleave = () => close(false);
		document.addEventListener('pointerdown', onpointerdown, true);
		document.addEventListener('scroll', onscroll, true);
		window.addEventListener('resize', onleave);
		window.addEventListener('blur', onleave);
		return () => {
			document.removeEventListener('pointerdown', onpointerdown, true);
			document.removeEventListener('scroll', onscroll, true);
			window.removeEventListener('resize', onleave);
			window.removeEventListener('blur', onleave);
		};
	}

	function focusRow(rowId: string | undefined) {
		if (!rowId) return;
		active = rowId;
		void tick().then(() => popover?.querySelector<HTMLElement>(`[role="treeitem"][data-id="${rowId}"]`)?.focus());
	}

	function onPopoverKey(e: KeyboardEvent) {
		if (e.key === 'Escape') {
			e.preventDefault();
			e.stopPropagation();
			close(true);
		} else if (e.key === 'Tab') {
			// Leaving the popover closes it; focus goes on from the field.
			e.preventDefault();
			close(true);
		}
	}

	function onFilterKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			focusRow(focusable);
		} else if (e.key === 'Enter') {
			// Enter while filtering takes the first match, or makes the folder when nothing matches.
			e.preventDefault();
			if (!filtering) return;
			if (rows[0]) choose(rows[0].id);
			else void create();
		}
	}

	function onRowKey(e: KeyboardEvent, row: Row, index: number) {
		const at = (i: number) => rows[i]?.id;
		switch (e.key) {
			case 'ArrowDown':
				if (index === rows.length - 1) popover?.querySelector<HTMLElement>('.create')?.focus();
				else focusRow(at(index + 1));
				break;
			case 'ArrowUp':
				if (index === 0) popover?.querySelector<HTMLInputElement>('input')?.focus();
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
				choose(row.id);
				break;
			default:
				return;
		}
		e.preventDefault();
	}

	function toggle(e: MouseEvent, folderId: string) {
		e.stopPropagation();
		if (expanded.has(folderId)) expanded.delete(folderId);
		else expanded.add(folderId);
	}
</script>

<button
	type="button"
	{id}
	class="field"
	aria-haspopup="dialog"
	aria-expanded={open}
	aria-labelledby="{id}-label {id}-path"
	bind:this={field}
	onclick={() => (open ? close(false) : void show())}
>
	{#if value === UNSORTED_ID}<Inbox />{:else}<FolderIcon />{/if}
	<span class="path" id="{id}-path">{label}</span>
	<ChevronDown />
</button>

{#if open}
	<div class="picker" role="dialog" aria-label="Choose a folder" tabindex="-1" popover="manual" bind:this={popover} onkeydown={onPopoverKey} {@attach placed} {@attach dismissals}>
		<input type="search" bind:value={filter} placeholder="Find or create a folder…" aria-label="Find or create a folder" autocomplete="off" onkeydown={onFilterKey} />
		{#if rows.length}
			<ul class="tree" role="tree" aria-label="Folders">
				{#each rows as row, i (row.id)}
					<li
						role="treeitem"
						data-id={row.id}
						aria-level={row.depth}
						aria-selected={row.id === value}
						aria-expanded={row.hasChildren ? expanded.has(row.id) : undefined}
						tabindex={row.id === focusable ? 0 : -1}
						class={{ 'menu-open': row.id === menuFor }}
						aria-haspopup={row.id === UNSORTED_ID ? undefined : 'menu'}
						aria-keyshortcuts={row.id === UNSORTED_ID ? undefined : 'Shift+F10'}
						style:--depth={row.depth - 1}
						onclick={() => choose(row.id)}
						onkeydown={(e) => onRowKey(e, row, i)}
						{@attach row.id !== UNSORTED_ID && menuTrigger((at, keyboard, el) => folderMenu(row.id, at, el, keyboard))}
					>
						{#if row.hasChildren}
							<!-- Clicking the arrow opens or closes the folder; keyboard users use Right and Left. -->
							<span class="twisty" aria-hidden="true" onclick={(e) => toggle(e, row.id)}><ChevronRight /></span>
						{:else if !filtering}
							<span class="twisty" aria-hidden="true"></span>
						{/if}
						{#if row.id === UNSORTED_ID}<Inbox class="icon" />{:else}<FolderIcon class="icon" />{/if}
						<span class="name" title={row.name}>{row.name}</span>
						{#if row.id === value}
							<Check class="check" />
						{:else}
							<span class="count"><span class="visually-hidden">, </span>{row.count}<span class="visually-hidden"> {row.count === 1 ? 'bookmark' : 'bookmarks'}</span></span>
						{/if}
						{#if row.id !== UNSORTED_ID}
							<!-- A pointer route to the menu; keyboard users open it with Shift+F10 or the menu key on the folder. -->
							<Tip text="More actions (Shift+F10)"
								><span
									class="more"
									aria-hidden="true"
									data-menu-button
									onclick={(e) => {
										e.stopPropagation();
										folderMenu(row.id, { kind: 'below', rect: e.currentTarget.getBoundingClientRect() }, e.currentTarget.closest('li')!, false);
									}}><Ellipsis /></span
								></Tip
							>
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
					else popover?.querySelector<HTMLInputElement>('input')?.focus();
				}}><FolderPlus />New folder "{typed}"</button
			>
		{/if}
	</div>
{/if}

{#if newInside}
	<FolderDialog
		parentId={newInside}
		ondone={(made) => made !== value && onchange(made)}
		onclose={() => {
			newInside = null;
			field?.focus();
		}}
	/>
{/if}

<style>
	/* The field looks like the text inputs around it, with the folder's icon and a chevron for the list. */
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
	.picker {
		inset: auto;
		margin: 0;
		max-width: calc(100vw - 1rem);
		max-height: min(24rem, calc(100dvh - 1rem));
		display: flex;
		flex-direction: column;
		gap: var(--space-1);
		padding: var(--space-1);
		/* The shadow doesn't show on a dark page, so dark gets an edge instead, as the menus do. */
		border: 1px solid light-dark(transparent, var(--line));
		border-radius: var(--radius-float);
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow-float);
	}
	.picker input {
		flex: none;
	}
	/* The rows follow the sidebar's tree: 1px apart, indented by depth, the chosen one shaded with the accent bar. */
	.tree {
		display: flex;
		flex-direction: column;
		gap: 1px;
		min-height: 0;
		overflow-y: auto;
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
		user-select: none;
	}
	@media (hover: hover) {
		li:hover {
			background: var(--surface-2);
		}
	}
	li[aria-selected='true'] {
		background: var(--surface-2);
		box-shadow: inset 3px 0 0 var(--accent);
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
	.count {
		color: var(--text-2);
		font-size: var(--step--1);
		font-variant-numeric: tabular-nums;
	}
	li :global(.check) {
		flex: none;
		color: var(--accent);
	}
	.more {
		display: inline-grid;
		place-items: center;
		width: var(--target);
		height: var(--target);
		margin-right: calc(-1 * var(--space-3));
		flex: none;
		border-radius: var(--radius);
		color: var(--text-2);
	}
	.more:hover {
		color: var(--text);
	}
	/* With a mouse, "…" takes the count's or tick's place while the folder is hovered, focused or has its menu open,
	   as in the sidebar. */
	@media (hover: hover) and (pointer: fine) {
		.more {
			display: none;
		}
		li:hover .more,
		li:focus-visible .more,
		li.menu-open .more {
			display: inline-grid;
		}
		li:has(.more):hover :is(.count, :global(.check)),
		li:has(.more):focus-visible :is(.count, :global(.check)),
		li.menu-open :is(.count, :global(.check)) {
			display: none;
		}
	}
	/* The row that makes a folder of what was typed: quiet, like a tree row, with the folder-plus icon. */
	.create {
		flex: none;
		display: flex;
		align-items: center;
		gap: var(--space-2);
		justify-content: flex-start;
		padding: 0 var(--space-3) 0 var(--space-1);
		border: none;
		background: transparent;
		color: var(--text);
		font-weight: 400;
		text-align: start;
	}
	.create :global(svg) {
		flex: none;
		color: var(--text-2);
	}
	@media (hover: hover) {
		.create:hover {
			background: var(--surface-2);
		}
	}
	@media (pointer: coarse) {
		li {
			-webkit-touch-callout: none;
		}
	}
</style>
