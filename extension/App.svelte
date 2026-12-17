<script lang="ts">
	import type { Platform } from '#lib/platform.ts';
	import { setPlatform } from '#lib/platform.ts';
	import ManagerShell from '#lib/ui/ManagerShell.svelte';

	/** One of the extension's pages (side panel or manager tab): the shared app with that page's Platform. */
	let { platform }: { platform: Platform } = $props();

	// The platform never changes for the life of the page.
	// svelte-ignore state_referenced_locally
	setPlatform(platform);
</script>

<ManagerShell />
