<script lang="ts">
	import '#lib/styles/tokens.css';
	import '#lib/styles/global.css';
	import { setPlatform } from '#lib/platform.ts';
	import ManagerShell from '#lib/ui/ManagerShell.svelte';
	import { extensionPlatform } from './platform.ts';

	/** The extension's pages (side panel and manager tab): the shared app with the extension's Platform. */
	setPlatform(extensionPlatform);
</script>

<ManagerShell />
