<script lang="ts">
	import { untrack } from 'svelte';
	import { findColors, findIcons, FOLDER_COLORS, ICONS_ROOT, tiles, type FolderColor, type IconFamily, type IndexIcon } from '#lib/core/folder-icons.ts';
	import { liveFolder, setFolderIcon } from '#lib/core/library.ts';
	import type { FolderIcon } from '#lib/core/types.ts';
	import Dialog from '#lib/ui/Dialog.svelte';
	import IconGrid, { type GridGroup, type GridIcon } from '#lib/ui/IconGrid.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/**
	 * Chooses a folder's icon: a color for the plain folder, or a picture from one of the icon families, shown one family
	 * at a time. Typing in the search box lists the colors and the pictures of every family that match; Enter there takes
	 * the first. Choosing one sets it at once and closes; "Use default icon" goes back to the plain folder. The list of
	 * pictures loads when the dialog opens.
	 */
	let { folderId, onclose }: { folderId: string; onclose: () => void } = $props();

	/** The most pictures a search shows. */
	const LIMIT = 300;

	const lib = getLibrary();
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

	/** The family shown: the one picked here, else the one the folder's picture is from, else the first. */
	let pickedFamily = $state<string | null>(null);
	const family = $derived.by(() => {
		const from = icon?.kind === 'picture' ? icon.family : null;
		return families?.find((f) => f.id === pickedFamily) ?? families?.find((f) => f.id === from) ?? families?.[0];
	});

	/** Each picture's tile, by family and name. */
	const tileOf = $derived(new Map((families ?? []).map((f) => [f.id, tiles(f)])));

	const searching = $derived(query.trim() !== '');
	const keyOf = (i: FolderIcon) => (i.kind === 'color' ? `color/${i.color}` : `${i.family}/${i.name}`);
	const current = $derived(icon ? keyOf(icon) : null);

	const colorIcon = (color: FolderColor): GridIcon => ({ key: `color/${color}`, label: color[0]!.toUpperCase() + color.slice(1), icon: { kind: 'color', color } });
	const pictures = (from: IconFamily, icons: readonly IndexIcon[]): GridIcon[] =>
		icons.map(([name, label]) => ({ key: `${from.id}/${name}`, label, icon: { kind: 'picture', family: from.id, name }, tile: tileOf.get(from.id)?.get(name) }));

	const colors = $derived((searching ? findColors(query) : FOLDER_COLORS).map(colorIcon));
	const results = $derived(findIcons(families ?? [], query, LIMIT));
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

	const stops = () => [...(body?.querySelectorAll<HTMLElement>('[role="listbox"] [role="option"][tabindex="0"]') ?? [])];

	function onSearchKey(e: KeyboardEvent) {
		if (e.key === 'ArrowDown') {
			e.preventDefault();
			stops()[0]?.focus();
		} else if (e.key === 'Enter') {
			e.preventDefault();
			const first = colors[0] ?? groups[0]?.icons[0];
			if (searching && first) void pick(first.icon);
		}
	}
</script>

<Dialog title={`Icon for "${name}"`} large closeButton {onclose}>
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
			onkeydown={onSearchKey}
		/>
		<p id="{id}-error" class="error" role="alert">{error}</p>
		<p class="visually-hidden" role="status">{status}</p>
	{/snippet}
	{#snippet children(close)}
		<div
			{@attach (node) => {
				body = node;
				dialog.close = close;
			}}
		>
			{#if colors.length}
				<section aria-labelledby="{id}-colors">
					<div class="heading">
						<h3 id="{id}-colors">Folder colors</h3>
						{#if !searching}
							<button type="button" class="quiet" disabled={icon === null} onclick={() => void pick(null)}>Use default icon</button>
						{/if}
					</div>
					<IconGrid label="Folder colors" groups={[{ title: '', icons: colors }]} {current} onpick={pick} onleave={() => searchInput?.focus()} />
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
			{:else if count}
				<section aria-labelledby="{id}-pictures">
					<div class="heading"><h3 id="{id}-pictures">Pictures</h3></div>
					{#if !searching}
						<div class="families" role="group" aria-label="Kind of picture">
							{#each families as f (f.id)}
								<button type="button" class="family" aria-pressed={f.id === family?.id} onclick={() => (pickedFamily = f.id)}>{f.title}</button>
							{/each}
						</div>
					{/if}
					{#key searching ? '' : family?.id}
						<IconGrid
							label="Pictures"
							{groups}
							{current}
							onpick={pick}
							onleave={() => {
								if (searching && colors.length) stops()[0]?.focus();
								else if (searching) searchInput?.focus();
								else body?.querySelector<HTMLElement>('.family[aria-pressed="true"]')?.focus();
							}}
						/>
					{/key}
					{#if results.more}
						<p class="hint">Showing the first {LIMIT}. Type more to narrow them down.</p>
					{:else if !searching && family}
						<p class="hint credit"><a href={family.url} target="_blank" rel="noopener noreferrer">{family.source}</a> by {family.by}, {family.license}</p>
					{/if}
				</section>
			{/if}
		</div>
	{/snippet}
</Dialog>

<style>
	section {
		margin-bottom: var(--space-4);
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
	.quiet {
		font-size: var(--step--1);
	}
	.quiet:disabled {
		opacity: 0.5;
		cursor: default;
	}
	.families {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-1);
		margin-bottom: var(--space-2);
	}
	.family {
		font-weight: 400;
	}
	/* The family shown: shaded with an edge, as the current icon is. */
	.family[aria-pressed='true'] {
		background: var(--surface-2);
		border-color: var(--control);
		font-weight: 600;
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
