<script lang="ts">
	import { setPlatform } from '#lib/platform.ts';
	import { webPlatform } from './web-platform.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	setPlatform(webPlatform);
</script>

<svelte:head>
	<title>Velella Bookmarks</title>
</svelte:head>

{@render children()}
