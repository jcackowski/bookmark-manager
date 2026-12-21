<script lang="ts">
	import FolderMark from '#lib/ui/FolderMark.svelte';
	import Tip from '#lib/ui/Tip.svelte';
	import Ellipsis from '@lucide/svelte/icons/ellipsis';
	import LinkIcon from '@lucide/svelte/icons/link';
	import { folderPath, homeOf, parentFolder, trashContents, trashEnds, type Library } from '#lib/core/library.ts';
	import { shownTitle, shownUrl, type Sort } from '#lib/core/types.ts';
	import { menuTrigger } from '#lib/ui/menu-trigger.ts';
	import type { Anchor } from '#lib/ui/place.ts';

	/**
	 * What's in Trash, in `sort`'s order (by when it was moved there, or by name): each folder or bookmark with where it came from and how long
	 * until it's deleted for good. Each row's menu (`onmenu`: Restore, Delete for good) opens from its "…" button,
	 * right-click, Shift+F10 or the menu key, or a long press, as in the bookmark list.
	 */
	let {
		library,
		sort,
		menuFor,
		onmenu
	}: {
		library: Library;
		/** Any sort but Manual: Trash has no order of its own. */
		sort: Sort;
		/** The entry whose menu is open, if any. */
		menuFor: string | null;
		onmenu: (kind: 'folder' | 'bookmark', id: string, at: Anchor, trigger: HTMLElement, keyboard: boolean) => void;
	} = $props();

	interface Entry {
		kind: 'folder' | 'bookmark';
		id: string;
		name: string;
		detail: string;
		/** Where it was, as a folder path; '' for the top level. */
		from: string;
		trashed: string;
	}

	const DAY = 86_400_000;

	const newestFirst = (a: Entry, b: Entry) => b.trashed.localeCompare(a.trashed) || a.id.localeCompare(b.id);
	const byName = (a: Entry, b: Entry) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' });
	const ORDER: Record<Sort, (a: Entry, b: Entry) => number> = {
		manual: newestFirst,
		'date-desc': newestFirst,
		'date-asc': (a, b) => newestFirst(b, a),
		'name-asc': (a, b) => byName(a, b) || newestFirst(a, b),
		'name-desc': (a, b) => byName(b, a) || newestFirst(a, b)
	};

	const entries = $derived.by(() => {
		const { folders, bookmarks } = trashContents(library);
		const out: Entry[] = [
			...folders.map((f): Entry => {
				const parent = parentFolder(library, f.id);
				return { kind: 'folder', id: f.id, name: f.name, detail: 'Folder', from: parent ? folderPath(library, parent) : '', trashed: f.trashed! };
			}),
			...bookmarks.map((b): Entry => ({ kind: 'bookmark', id: b.id, name: shownTitle(b), detail: shownUrl(b.url), from: folderPath(library, homeOf(library, b)), trashed: b.trashed! }))
		];
		return out.sort(ORDER[sort]);
	});

	function left(trashed: string): string {
		const days = Math.ceil((Date.parse(trashEnds(trashed)) - Date.now()) / DAY);
		return days <= 0 ? 'Deleted for good today' : days === 1 ? '1 day left' : `${days} days left`;
	}

	const menuButton = (row: HTMLElement) => row.querySelector<HTMLElement>('[data-menu-button]')!;
</script>

{#if entries.length === 0}
	<p class="empty">Trash is empty. Folders and bookmarks you move to Trash stay here for 30 days, then they're deleted for good.</p>
{:else}
	<ul class="list">
		{#each entries as e (e.id)}
			<li class={{ 'menu-open': e.id === menuFor }} {@attach menuTrigger((at, keyboard, row) => onmenu(e.kind, e.id, at, menuButton(row), keyboard))}>
				<span class="kind" aria-hidden="true">{#if e.kind === 'folder'}<FolderMark icon={library.folders.get(e.id)?.icon ?? null} />{:else}<LinkIcon />{/if}</span>
				<div class="text">
					<p class="name">{e.name}</p>
					<p class="meta">
						<span class="detail">{e.detail}</span>
						<span>{e.from ? `from ${e.from}` : 'from the top level'}</span>
						<span>{left(e.trashed)}</span>
					</p>
				</div>
				<Tip text="More actions"><button
					type="button"
					class="icon-button more"
					aria-label="Actions for {e.name}"
					aria-haspopup="menu"
					aria-expanded={e.id === menuFor}
					data-menu-button
					data-trash={e.id}
					onclick={(ev) => onmenu(e.kind, e.id, { kind: 'below', rect: ev.currentTarget.getBoundingClientRect() }, ev.currentTarget, ev.detail === 0)}><Ellipsis /></button
				></Tip>
			</li>
		{/each}
	</ul>
{/if}

<style>
	.list {
		list-style: none;
		margin: 0;
		padding: 0;
	}
	li {
		display: flex;
		align-items: flex-start;
		gap: var(--space-3);
		padding: var(--space-3) var(--space-4);
		border-bottom: 1px solid var(--line);
	}
	/* Narrow windows bring the sides in, as the toolbar does, so the rows line up with the search box. */
	@media (max-width: 679px) {
		li {
			padding-inline: var(--space-3);
		}
	}
	@media (hover: hover) {
		li:hover {
			background: var(--surface-2);
		}
	}
	.kind {
		display: grid;
		place-items: center;
		flex: none;
		color: var(--text-2);
		padding-top: 0.125rem;
	}
	.text {
		flex: 1;
		min-width: 0;
	}
	.name {
		margin: 0;
		font-family: var(--font-read);
		font-size: var(--step-1);
		font-weight: 500;
		line-height: 1.35;
		overflow-wrap: anywhere;
	}
	.meta {
		display: flex;
		flex-wrap: wrap;
		gap: 0 var(--space-3);
		margin: 0;
		color: var(--text-2);
		font-size: var(--step--1);
	}
	/* One line, like the bookmark list's address. */
	.detail {
		max-width: 100%;
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.more {
		margin: calc(-1 * var(--space-1)) calc(-1 * var(--space-2)) 0 0;
	}
	@media (hover: hover) and (pointer: fine) {
		.more {
			opacity: 0;
		}
		li:hover .more,
		li:focus-within .more,
		li.menu-open .more {
			opacity: 1;
		}
	}
	@media (pointer: coarse) {
		li {
			user-select: none;
			-webkit-touch-callout: none;
		}
	}
	.empty {
		margin: 0;
		padding: var(--space-6) var(--space-4);
		color: var(--text-2);
	}
</style>
