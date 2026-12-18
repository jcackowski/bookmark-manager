<script lang="ts">
	import type { SyncBadge } from '#lib/ui/sync.svelte.ts';

	/** Sync at a glance: a coloured dot and its words. The words carry the meaning; the colour only backs them up. */
	let { badge }: { badge: SyncBadge } = $props();
</script>

<span class="sync-dot">
	<span class={['dot', badge.tone, badge.pulse && 'pulse']} aria-hidden="true"></span>
	<span class="label">{badge.label}</span>
</span>

<style>
	.sync-dot {
		display: inline-flex;
		align-items: center;
		gap: var(--space-2);
		font-size: var(--step--1);
		color: var(--text-2);
		white-space: nowrap;
	}
	.dot {
		flex: none;
		width: var(--space-2);
		height: var(--space-2);
		border-radius: 50%;
		background: var(--dot);
	}
	.ok {
		--dot: var(--ok);
	}
	.busy {
		--dot: var(--accent);
	}
	.warn {
		--dot: var(--warn);
	}
	.error {
		--dot: var(--danger);
	}
	/* Off is a ring, not a filled dot, so it reads as absent rather than as a fourth colour. */
	.off {
		background: none;
		box-shadow: inset 0 0 0 2px var(--control);
	}
	@media (prefers-reduced-motion: no-preference) {
		.pulse {
			animation: pulse 1.2s ease-in-out infinite alternate;
		}
	}
	@keyframes pulse {
		to {
			opacity: 0.3;
		}
	}
</style>
