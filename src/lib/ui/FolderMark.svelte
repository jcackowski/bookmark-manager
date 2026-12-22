<script lang="ts">
	import Folder from '@lucide/svelte/icons/folder';
	import FolderOpen from '@lucide/svelte/icons/folder-open';
	import { iconColor, iconUrl } from '#lib/core/folder-icons.ts';
	import type { FolderIcon } from '#lib/core/types.ts';

	/**
	 * A folder's icon: its picture, else the plain folder, in its color if it has one. A picture that can't be loaded
	 * (one this version doesn't have, or one not seen on this device before going offline) shows as the plain folder.
	 * `open` draws the plain folder open; a picture stays as it is.
	 * It's decorative: the folder's name is always beside it.
	 */
	let { icon, open = false }: { icon: FolderIcon | null; open?: boolean } = $props();

	const url = $derived(iconUrl(icon));
	const color = $derived(iconColor(icon));
	const Plain = $derived(open ? FolderOpen : Folder);
	/** The address that failed to load, so another picture gets its own try. */
	let failed = $state<string | null>(null);
</script>

{#if url && url !== failed}
	<img class="icon" src={url} alt="" draggable="false" onerror={() => (failed = url)} />
{:else}
	<Plain class="icon" style={color ? `color: var(--folder-${color})` : undefined} />
{/if}

<style>
	img {
		flex: none;
		width: var(--icon);
		height: var(--icon);
	}
</style>
