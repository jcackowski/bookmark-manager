<script lang="ts">
	import { getPlatform } from '#lib/platform.ts';
	import StorageCheck from '#lib/ui/StorageCheck.svelte';

	/** The app's frame, the same in the web app, the extension's full-tab manager and its side panel. */
	const platform = getPlatform();
</script>

<main>
	<h1>Bookmarks</h1>
	<p class="where">{platform.kind === 'extension' ? 'Running in the browser extension.' : 'Running as the web app.'}</p>
	<StorageCheck />
</main>

<style>
	main {
		max-width: 40rem;
		padding: var(--space-6) var(--space-4);
	}
	h1 {
		font-size: 1.5rem;
		line-height: 1.2;
		margin: 0 0 var(--space-1);
	}
	.where {
		color: var(--text-2);
		margin: 0 0 var(--space-6);
	}
</style>
