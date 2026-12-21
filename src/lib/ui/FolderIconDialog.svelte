<script lang="ts">
	import ArrowLeft from '@lucide/svelte/icons/arrow-left';
	import { tick, untrack } from 'svelte';
	import { findColors, findIcons, FOLDER_COLORS, ICONS_ROOT, matchesName, pickedIcons, tiles, type FolderColor, type IconFamily, type IndexIcon } from '#lib/core/folder-icons.ts';
	import { liveFolder, setFolderIcon } from '#lib/core/library.ts';
	import type { FolderIcon } from '#lib/core/types.ts';
	import { getBackStack } from '#lib/ui/back-stack.ts';
	import Dialog, { isNarrowWindow } from '#lib/ui/Dialog.svelte';
	import FolderMark from '#lib/ui/FolderMark.svelte';
	import IconGrid, { nearestInRow, type GridGroup, type GridIcon } from '#lib/ui/IconGrid.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/**
	 * Chooses a folder's icon: the default plain folder, that folder in a color, or a picture. It opens on the colors
	 * and a few pictures from each family; "Show all" shows one family in full, and Back (the button, or the browser's
	 * where the dialog fills the window) returns. Typing in the search box lists the colors and the pictures of every
	 * family that match; Enter there takes the first. Choosing one sets it at once and closes. The list of pictures
	 * loads when the dialog opens.
	 */
	let { folderId, onclose }: { folderId: string; onclose: () => void } = $props();

	/** The most pictures a search shows. */
	const LIMIT = 300;

	const lib = getLibrary();
	const back = getBackStack();
	const id = $props.id();
	const folder = $derived(liveFolder(lib.library, folderId));
	const name = untrack(() => folder?.name ?? '');
	const icon = $derived(folder?.icon ?? null);

	let query = $state('');
	let error = $state('');
	let searchInput: HTMLInputElement | undefined = $state();
	let body: HTMLDivElement | undefined = $state();
	/** Closes the dialog, from inside its content. */
	const dialog = { close: () => {} };

	async function load(): Promise<IconFamily[]> {
		const response = await fetch(`${ICONS_ROOT}/index.json`);
		if (!response.ok) throw new Error(`The list of icons came back as ${response.status}.`);
		return response.json();
	}
	let families = $state.raw<IconFamily[] | null>(null);
	let loadFailed = $state(false);
	function loadFamilies() {
		loadFailed = false;
		load().then(
			(list) => (families = list),
			() => (loadFailed = true)
		);
	}
	loadFamilies();

	/** The family shown in full, or null for the colors and picks. */
	let shown = $state<string | null>(null);
	const family = $derived(families?.find((f) => f.id === shown) ?? null);
	const sizeOf = (f: IconFamily) => f.groups.reduce((n, g) => n + g.icons.length, 0);
	let familyTitle: HTMLHeadingElement | undefined = $state();
	/** How far the dialog was scrolled when "Show all" was pressed. */
	let scrolled = 0;
	/** Takes the Back entry of the family shown off, when it closes some other way than Back. */
	let takeBackEntry = () => {};

	const scroller = () => body?.closest('dialog');

	async function showAll(id: string) {
		scrolled = scroller()?.scrollTop ?? 0;
		shown = id;
		if (isNarrowWindow()) takeBackEntry = back.open(() => void showPicks());
		await tick();
		scroller()?.scrollTo(0, 0);
		familyTitle?.focus({ preventScroll: true });
	}

	/** Back to the colors and picks, where "Show all" was pressed. */
	async function showPicks() {
		const from = shown;
		takeBackEntry = () => {};
		shown = null;
		query = '';
		await tick();
		scroller()?.scrollTo(0, scrolled);
		body?.querySelector<HTMLElement>(`[data-show-all="${from}"]`)?.focus({ preventScroll: true });
	}

	/** Each picture's tile, by family and name. */
	const tileOf = $derived(new Map((families ?? []).map((f) => [f.id, tiles(f)])));

	const searching = $derived(query.trim() !== '');
	const keyOf = (i: FolderIcon) => (i.kind === 'color' ? `color/${i.color}` : `${i.family}/${i.name}`);
	const DEFAULT: GridIcon = { key: 'default', label: 'Default', icon: null };
	const current = $derived(icon ? keyOf(icon) : DEFAULT.key);

	const colorIcon = (color: FolderColor): GridIcon => ({ key: `color/${color}`, label: color[0]!.toUpperCase() + color.slice(1), icon: { kind: 'color', color } });
	const pictures = (from: IconFamily, icons: readonly IndexIcon[]): GridIcon[] =>
		icons.map(([name, label]) => ({ key: `${from.id}/${name}`, label, icon: { kind: 'picture', family: from.id, name }, tile: tileOf.get(from.id)?.get(name) }));

	const colors = $derived([...(!searching || matchesName(query, DEFAULT.label) ? [DEFAULT] : []), ...(searching ? findColors(query) : FOLDER_COLORS).map(colorIcon)]);
	const results = $derived(findIcons(families ?? [], query, LIMIT));
	/** What the pictures' one grid holds: what was found, or the family shown. */
	const groups = $derived.by((): GridGroup[] => {
		if (searching) return results.found.map((r) => ({ title: r.family.title, icons: pictures(r.family, r.icons) }));
		return family ? family.groups.map((g) => ({ title: g.title, icons: pictures(family, g.icons) })) : [];
	});
	const count = $derived(groups.reduce((n, g) => n + g.icons.length, 0));
	const nothing = $derived(searching && families !== null && !colors.length && !count);
	/** What a search found, for screen readers. */
	const status = $derived(!searching || !families ? '' : nothing ? 'No icons match' : `${colors.length + count}${results.more ? ' or more' : ''} ${colors.length + count === 1 ? 'icon' : 'icons'}`);

	async function pick(next: FolderIcon | null) {
		error = '';
		try {
			await lib.apply((l, now) => setFolderIcon(l, folderId, next, now));
		} catch (e) {
			error = (e as Error).message;
			return;
		}
		dialog.close();
	}

	const grids = () => [...(body?.querySelectorAll<HTMLElement>('[role="listbox"]') ?? [])];

	/** Up or Down past the end of a grid: on to the next one that way, or up to the search box from the first. */
	function leaveGrid(step: -1 | 1, left: number) {
		const all = grids();
		const at = all.findIndex((g) => g.contains(document.activeElement));
		const next = all[at + step];
		if (next) {
			const cells = [...next.querySelectorAll<HTMLElement>('[role="option"]')];
			nearestInRow(cells, cells.at(step === 1 ? 0 : -1)!.offsetTop, left)?.focus();
		} else if (step === -1) searchInput?.focus();
	}

	function onSearchKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			grids()[0]?.querySelector<HTMLElement>('[role="option"][tabindex="0"]')?.focus();
		} else if (e.key === 'Enter') {
			e.preventDefault();
			const first = colors[0] ?? groups[0]?.icons[0];
			if (searching && first) void pick(first.icon);
		}
	}
</script>

<Dialog title={`Icon for "${name}"`} large closeButton {onclose}>
	{#snippet icon()}
		<span class="now"><FolderMark icon={folder?.icon ?? null} /></span>
	{/snippet}
	{#snippet top()}
		<!-- svelte-ignore a11y_autofocus -->
		<input
			type="search"
			bind:this={searchInput}
			bind:value={query}
			placeholder="Search icons and colors…"
			aria-label="Search icons and colors"
			aria-describedby="{id}-error"
			autocomplete="off"
			autofocus
			oninput={() => scroller()?.scrollTo(0, 0)}
			onkeydown={onSearchKey}
		/>
		<p id="{id}-error" class="error" role="alert">{error}</p>
		<p class="visually-hidden" role="status">{status}</p>
		{#if family && !searching}
			<div class="family">
				<button
					type="button"
					onclick={() => {
						takeBackEntry();
						void showPicks();
					}}><ArrowLeft />Back</button
				>
				<h3 id="{id}-family" tabindex="-1" bind:this={familyTitle}>{family.title}</h3>
			</div>
		{/if}
	{/snippet}
	{#snippet children(close)}
		<div
			{@attach (node) => {
				body = node;
				dialog.close = close;
			}}
		>
			{#if colors.length && (searching || !family)}
				<section class="colors">
					<IconGrid label="Folder colors" groups={[{ title: '', icons: colors }]} {current} onpick={pick} onleave={leaveGrid} />
				</section>
			{/if}
			{#if nothing}
				<p class="hint">No icons match</p>
			{:else if loadFailed}
				<section>
					<p class="hint">The pictures couldn't be loaded. Check your connection, then try again.</p>
					<button type="button" onclick={loadFamilies}>Try again</button>
				</section>
			{:else if !families}
				<p class="hint">Loading pictures…</p>
			{:else if searching || family}
				{#if count}
					<section>
						{#key searching ? '' : family?.id}
							<IconGrid label={searching || !family ? 'Pictures' : family.title} {groups} {current} onpick={pick} onleave={leaveGrid} />
						{/key}
						{#if results.more}
							<p class="hint">Showing the first {LIMIT}. Type more to narrow them down.</p>
						{:else if !searching && family}
							<p class="hint credit"><a href={family.url} target="_blank" rel="noopener noreferrer">{family.source}</a> by {family.by}, {family.license}</p>
						{/if}
					</section>
				{/if}
			{:else}
				{#each families as f (f.id)}
					<section>
						<div class="heading">
							<h3>{f.title}</h3>
							<button type="button" class="all" data-show-all={f.id} aria-label="Show all {sizeOf(f).toLocaleString('en')} {f.title} icons" onclick={() => void showAll(f.id)}
								>Show all {sizeOf(f).toLocaleString('en')}</button
							>
						</div>
						<IconGrid label={f.title} groups={[{ title: '', icons: pictures(f, pickedIcons(f)) }]} {current} onpick={pick} onleave={leaveGrid} />
					</section>
				{/each}
			{/if}
		</div>
	{/snippet}
</Dialog>

<style>
	section {
		margin-bottom: var(--space-4);
	}
	/* Stands clear of the search box above it. */
	.colors {
		margin-top: var(--space-2);
	}
	.heading {
		display: flex;
		align-items: center;
		justify-content: space-between;
		gap: var(--space-2);
		min-height: var(--target);
	}
	h3 {
		margin: 0;
		font-size: var(--step-0);
		font-weight: 600;
	}
	/* Borderless, its words ending at the grid's edge. */
	.all {
		margin-right: calc(-1 * var(--space-3));
		border-color: transparent;
		background: none;
		color: var(--text-2);
		font-size: var(--step--1);
	}
	.all:hover {
		background: var(--surface-2);
		color: var(--text);
	}
	.now {
		display: inline-flex;
		color: var(--text-2);
	}
	.family {
		display: flex;
		align-items: center;
		gap: var(--space-3);
		margin-top: var(--space-2);
	}
	.credit {
		margin-top: var(--space-4);
	}
	.error {
		margin: var(--space-2) 0 0;
	}
	.error:empty {
		display: none;
	}
</style>
