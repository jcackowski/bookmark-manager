<script lang="ts" module>
	import type { Tile } from '#lib/core/folder-icons.ts';
	import type { FolderIcon } from '#lib/core/types.ts';

	export interface GridIcon {
		/** Unique in the grid. */
		key: string;
		label: string;
		/** Null for the default: the plain folder. */
		icon: FolderIcon | null;
		/** Where its picture is on its family's sheet; absent for a color. */
		tile?: Tile;
	}
	/** Icons under a heading; an empty title shows none. */
	export interface GridGroup {
		title: string;
		icons: GridIcon[];
	}

	/** Of the cells in the row at `top`, the one closest to `left` (both as offsets in the dialog). */
	export function nearestInRow(cells: readonly HTMLElement[], top: number, left: number): HTMLElement | undefined {
		let best: HTMLElement | undefined;
		for (const c of cells) {
			if (c.offsetTop === top && (!best || Math.abs(c.offsetLeft - left) < Math.abs(best.offsetLeft - left))) best = c;
		}
		return best;
	}
</script>

<script lang="ts">
	import { iconColor } from '#lib/core/folder-icons.ts';
	import Folder from '@lucide/svelte/icons/folder';

	/**
	 * Icons to choose one from: a WAI-ARIA listbox laid out as a grid, with one tab stop. Left and Right go through them,
	 * Up and Down by rows (past the first or last row they call `onleave`), Home and End to the ends; Enter, Space or a click
	 * chooses (`onpick`). The current one is marked. Group names stay under the dialog's header while their icons scroll. Pictures are
	 * tiles of one image per family: an `<img>` of an SVG file for each would freeze the page for seconds.
	 */
	interface Props {
		label: string;
		groups: GridGroup[];
		/** The key of the icon the folder has now, if it's one of these. */
		current: string | null;
		onpick: (icon: FolderIcon | null) => void;
		/** Up (-1) or Down (1) was pressed with no row further that way, on the cell at offset `left`. */
		onleave: (step: -1 | 1, left: number) => void;
	}

	let { label, groups, current, onpick, onleave }: Props = $props();

	const id = $props.id();
	let grid: HTMLDivElement | undefined = $state();
	/** The icon focus was last on. */
	let active = $state<string | null>(null);

	const all = $derived(groups.flatMap((g) => g.icons));
	const keys = $derived(new Set(all.map((i) => i.key)));
	/** The icon with the tab stop: the last one focused, else the current one, else the first. */
	const focusable = $derived(active !== null && keys.has(active) ? active : current !== null && keys.has(current) ? current : all[0]?.key);

	const cells = () => [...(grid?.querySelectorAll<HTMLElement>('[role="option"]') ?? [])];

	/** The cell nearest above or below: in the next row that way, the one closest to the same column. */
	function vertical(list: HTMLElement[], from: number, step: -1 | 1): HTMLElement | undefined {
		const { offsetTop: top, offsetLeft: left } = list[from]!;
		let i = from;
		while (list[i] && list[i]!.offsetTop === top) i += step;
		return list[i] && nearestInRow(list, list[i]!.offsetTop, left);
	}

	function onkeydown(e: KeyboardEvent, item: GridIcon) {
		if (e.ctrlKey || e.metaKey || e.altKey) return;
		const list = cells();
		const at = list.indexOf(e.currentTarget as HTMLElement);
		let target: HTMLElement | undefined;
		switch (e.key) {
			case 'ArrowRight':
				target = list[at + 1];
				break;
			case 'ArrowLeft':
				target = list[at - 1];
				break;
			case 'ArrowDown':
				target = vertical(list, at, 1);
				if (!target) onleave(1, list[at]!.offsetLeft);
				break;
			case 'ArrowUp':
				target = vertical(list, at, -1);
				if (!target) onleave(-1, list[at]!.offsetLeft);
				break;
			case 'Home':
				target = list[0];
				break;
			case 'End':
				target = list.at(-1);
				break;
			case 'Enter':
			case ' ':
				onpick(item.icon);
				break;
			default:
				return;
		}
		e.preventDefault();
		target?.focus();
	}
</script>

<div class="grid" role="listbox" aria-label={label} bind:this={grid}>
	{#each groups as g, n (g.title)}
		<div role="group" aria-labelledby={g.title ? `${id}-${n}` : undefined} aria-label={g.title ? undefined : label}>
			{#if g.title}<div class="title" id="{id}-{n}" role="presentation">{g.title}</div>{/if}
			<div class="cells" role="presentation">
				{#each g.icons as item (item.key)}
					{@const color = iconColor(item.icon)}
					<div
						role="option"
						aria-label={item.label}
						aria-selected={item.key === current}
						tabindex={item.key === focusable ? 0 : -1}
						onclick={() => onpick(item.icon)}
						onfocus={() => (active = item.key)}
						onkeydown={(e) => onkeydown(e, item)}
					>
						{#if item.tile}
							<span
								class="picture"
								style:background-image="url({item.tile.url})"
								style:background-size={item.tile.size}
								style:background-position={item.tile.position}
							></span>
						{:else}
							<Folder style={color ? `color: var(--folder-${color})` : undefined} />
						{/if}
					</div>
				{/each}
			</div>
		</div>
	{/each}
</div>

<style>
	.title {
		position: sticky;
		top: var(--dialog-top, 0);
		padding: var(--space-2) 0 var(--space-1);
		background: var(--surface);
		color: var(--text-2);
		font-size: var(--step--1);
	}
	/* Cells keep the target size and share out the width that's left, so the rows reach both edges. */
	.cells {
		display: grid;
		grid-template-columns: repeat(auto-fill, minmax(var(--target), 1fr));
		gap: var(--space-1);
	}
	[role='option'] {
		display: grid;
		place-items: center;
		height: var(--target);
		border-radius: var(--radius);
		/* The default, the plain folder; a color sets its own. */
		color: var(--text-2);
		cursor: pointer;
		user-select: none;
		outline-offset: -2px;
	}
	/* Focus scrolls a cell clear of the group name stuck above it. */
	.title + .cells [role='option'] {
		scroll-margin-top: calc(var(--space-6) + var(--space-3));
	}
	@media (hover: hover) {
		[role='option']:hover {
			background: var(--surface-2);
		}
	}
	/* The current icon: shaded as a chosen row is, with an edge, since the shade alone is faint. */
	[role='option'][aria-selected='true'] {
		background: var(--surface-2);
		box-shadow: inset 0 0 0 1px var(--control);
	}
	.picture,
	[role='option'] :global(svg) {
		width: var(--space-6);
		height: var(--space-6);
	}
</style>
