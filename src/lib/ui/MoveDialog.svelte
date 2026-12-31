<script lang="ts">
	import { untrack } from 'svelte';
	import { homeOf, liveFolder, moveBookmarks, moveFolders } from '#lib/core/library.ts';
	import { shownTitle } from '#lib/core/types.ts';
	import FolderChooser from '#lib/ui/FolderChooser.svelte';
	import { getLibrary } from '#lib/ui/library.svelte.ts';
	import { rememberFolder } from '#lib/ui/recent-folders.ts';

	/**
	 * Moves folders (into another folder or the top level) or bookmarks (into another folder): the way to move things
	 * without dragging, for one or a batch. Choosing a folder in the chooser moves them. `ondone` gets the folder they
	 * went into, or null for the top level.
	 */
	let { kind, ids, ondone, onclose }: { kind: 'folder' | 'bookmark'; ids: string[]; ondone: (into: string | null) => void; onclose: () => void } = $props();

	const lib = getLibrary();

	// Where they are when the chooser opens (ticked when they share a place), and its title.
	const start = untrack(() => {
		const l = lib.library;
		const places = ids.map((id) => {
			if (kind === 'folder') return liveFolder(l, id)?.parentId ?? null;
			const b = l.bookmarks.get(id);
			return b ? homeOf(l, b) : null;
		});
		const shared = places.every((p) => p === places[0]) ? places[0] : undefined;
		let title: string;
		if (ids.length > 1) title = `Move ${ids.length} ${kind === 'folder' ? 'folders' : 'bookmarks'}`;
		else if (kind === 'folder') title = `Move "${liveFolder(l, ids[0]!)?.name ?? ''}"`;
		else {
			const b = l.bookmarks.get(ids[0]!);
			title = `Move "${b ? shownTitle(b) : ''}"`;
		}
		return { place: shared, title };
	});

	async function move(into: string | null) {
		if (kind === 'folder') await lib.apply((l, now) => moveFolders(l, ids, into, now));
		else {
			await lib.apply((l, now) => moveBookmarks(l, ids, into!, now));
			rememberFolder(into!);
		}
		ondone(into);
	}
</script>

<FolderChooser title={start.title} library={lib.library} {kind} moving={kind === 'folder' ? ids : []} value={start.place} onchoose={move} {onclose} />
