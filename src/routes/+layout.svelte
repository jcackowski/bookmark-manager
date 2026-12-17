<script lang="ts">
	import '#lib/styles/tokens.css';
	import '#lib/styles/global.css';
	import { setPlatform } from '#lib/platform.ts';
	import { webPlatform } from './web-platform.ts';
	import type { LayoutProps } from './$types';

	let { children }: LayoutProps = $props();

	setPlatform(webPlatform);
</script>

<svelte:head>
	<title>Bookmarks</title>
</svelte:head>

{@render children()}
