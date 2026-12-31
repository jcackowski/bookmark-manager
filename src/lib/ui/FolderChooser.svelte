<script lang="ts">
	import { untrack, type ComponentProps } from 'svelte';
	import { folderOptions } from '#lib/core/library.ts';
	import Dialog from '#lib/ui/Dialog.svelte';
	import FolderList from '#lib/ui/FolderList.svelte';
	import { recentFolders } from '#lib/ui/recent-folders.ts';

	/**
	 * Chooses a folder in a modal panel, from `FolderList`: where a bookmark goes, or where folders move to. The folders
	 * used last come first, without the one things are in now or any the moving folders can't go into. The filter
	 * box is in the dialog's header, which stays put while the folders scroll. The dialog closes once `onchoose` has
	 * worked; Escape or the close × closes it without choosing.
	 */
	interface Props extends Pick<ComponentProps<typeof FolderList>, 'library' | 'kind' | 'moving' | 'value' | 'onchoose'> {
		title: string;
		onclose: () => void;
	}

	let { title, onclose, ...choice }: Props = $props();

	/** As the chooser opened, so choosing one doesn't reorder them while it slides out. */
	const recent = untrack(() => {
		const open = new Set(folderOptions(choice.library, choice.moving ?? []).map((o) => o.id));
		return recentFolders(choice.library, (id) => id !== choice.value && open.has(id));
	});

	/** Closes the dialog, from inside its content. */
	let closeDialog = () => {};
</script>

<FolderList {...choice} {recent} autofocus onchosen={() => closeDialog()}>
	{#snippet frame(filter, list)}
		<Dialog {title} large closeButton panel top={filter} {onclose}>
			{#snippet children(close)}
				<div {@attach () => void (closeDialog = close)}>{@render list()}</div>
			{/snippet}
		</Dialog>
	{/snippet}
</FolderList>
