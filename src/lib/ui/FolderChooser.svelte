<script lang="ts">
	import type { ComponentProps } from 'svelte';
	import Dialog from '#lib/ui/Dialog.svelte';
	import FolderList from '#lib/ui/FolderList.svelte';

	/**
	 * Chooses a folder in a modal dialog, from `FolderList`: where a bookmark goes, or where folders move to. The filter
	 * box is in the dialog's header, which stays put while the folders scroll. The dialog closes once `onchoose` has
	 * worked; Escape or the close × closes it without choosing.
	 */
	interface Props extends Pick<ComponentProps<typeof FolderList>, 'library' | 'kind' | 'moving' | 'value' | 'onchoose'> {
		title: string;
		onclose: () => void;
	}

	let { title, onclose, ...choice }: Props = $props();

	/** Closes the dialog, from inside its content. */
	let closeDialog = () => {};
</script>

<FolderList {...choice} autofocus onchosen={() => closeDialog()}>
	{#snippet frame(filter, list)}
		<Dialog {title} large closeButton back top={filter} {onclose}>
			{#snippet children(close)}
				<div {@attach () => void (closeDialog = close)}>{@render list()}</div>
			{/snippet}
		</Dialog>
	{/snippet}
</FolderList>
