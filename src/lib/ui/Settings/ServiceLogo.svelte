<script lang="ts">
	import Cloud from '@lucide/svelte/icons/cloud';
	import type { SyncConnector } from '#lib/platform.ts';

	/**
	 * A sync service's own logo, in its own colours, for beside the service's name (so it's hidden from screen readers).
	 * A service without one gets a plain cloud.
	 * Brand colours are fixed by the service, so they're written here rather than taken from the tokens.
	 */
	let { id }: { id: SyncConnector['id'] } = $props();
</script>

{#if id === 'google-drive'}
	<svg class="logo" viewBox="0 0 87.3 78" aria-hidden="true">
		<path d="m6.6 66.85 3.85 6.65c.8 1.4 1.95 2.5 3.3 3.3l13.75-23.8h-27.5c0 1.55.4 3.1 1.2 4.5z" fill="#0066da" />
		<path d="m43.65 25-13.75-23.8c-1.35.8-2.5 1.9-3.3 3.3l-25.4 44a9.06 9.06 0 0 0 -1.2 4.5h27.5z" fill="#00ac47" />
		<path d="m73.55 76.8c1.35-.8 2.5-1.9 3.3-3.3l1.6-2.75 7.65-13.25c.8-1.4 1.2-2.95 1.2-4.5h-27.502l5.852 11.5z" fill="#ea4335" />
		<path d="m43.65 25 13.75-23.8c-1.35-.8-2.9-1.2-4.5-1.2h-18.5c-1.6 0-3.15.45-4.5 1.2z" fill="#00832d" />
		<path d="m59.8 53h-32.3l-13.75 23.8c1.35.8 2.9 1.2 4.5 1.2h50.8c1.6 0 3.15-.45 4.5-1.2z" fill="#2684fc" />
		<path d="m73.4 26.5-12.7-22c-.8-1.4-1.95-2.5-3.3-3.3l-13.75 23.8 16.15 28h27.45c0-1.55-.4-3.1-1.2-4.5z" fill="#ffba00" />
	</svg>
{:else}
	<span class="logo plain"><Cloud aria-hidden="true" /></span>
{/if}

<style>
	.logo {
		flex: none;
		width: var(--logo-size, var(--icon));
		height: auto;
	}
	.plain {
		display: grid;
		place-items: center;
		color: var(--text-2);
	}
</style>
