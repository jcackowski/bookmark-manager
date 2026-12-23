<script lang="ts">
	import type { DragState } from '#lib/ui/drag.svelte.ts';

	/**
	 * What a drag shows: a badge by the pointer naming what's moving, and where it would land: a line between rows
	 * (upright between cards in columns), or an outline around the folder it would go into. Nothing here takes the pointer.
	 */
	let { drag }: { drag: DragState } = $props();

	const c = $derived(drag.current);
	const t = $derived(c?.target && !c.target.blocked ? c.target : null);
</script>

{#if c}
	<div class="badge" style:translate="{c.x + 14}px {c.y + 14}px">{c.payload.label}</div>
	{#if t?.where === 'inside'}
		<div class="into" style:left="{t.rect.left}px" style:top="{t.rect.top}px" style:width="{t.rect.width}px" style:height="{t.rect.height}px"></div>
	{:else if t?.axis === 'x'}
		<div class="line upright" style:left="{(t.where === 'before' ? t.rect.left : t.rect.right) - 1}px" style:top="{t.rect.top}px" style:height="{t.rect.height}px"></div>
	{:else if t}
		<div class="line" style:left="{t.rect.left}px" style:top="{(t.where === 'before' ? t.rect.top : t.rect.bottom) - 1}px" style:width="{t.rect.width}px"></div>
	{/if}
{/if}

<style>
	.badge,
	.line,
	.into {
		position: fixed;
		z-index: 20;
		pointer-events: none;
	}
	.badge {
		top: 0;
		left: 0;
		max-width: 16rem;
		padding: var(--space-1) var(--space-2);
		overflow: hidden;
		border-radius: var(--radius);
		background: var(--text);
		color: var(--surface);
		box-shadow: var(--shadow-float);
		font-size: var(--step--1);
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.line {
		height: 2px;
		background: var(--focus);
	}
	.line.upright {
		width: 2px;
	}
	.into {
		border: 2px solid var(--focus);
		border-radius: var(--radius);
	}
</style>
