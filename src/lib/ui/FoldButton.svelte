<script lang="ts">
	import ChevronRight from '@lucide/svelte/icons/chevron-right';
	import Tip from '#lib/ui/Tip.svelte';

	/**
	 * The chevron at the end of a sidebar section's heading row that folds its list away and back: pointing down while
	 * the list shows, right while it's folded, turning as the tree's chevrons do.
	 */
	let {
		folded,
		what,
		controls,
		ontoggle
	}: {
		folded: boolean;
		/** What the section lists, for the button's name ("folders": "Collapse folders"). */
		what: string;
		/** The id of the list it shows and hides. */
		controls: string;
		ontoggle: () => void;
	} = $props();

	const label = $derived(`${folded ? 'Expand' : 'Collapse'} ${what}`);
</script>

<Tip text={label}
	><button type="button" class={['icon-button', 'fold', folded && 'folded']} aria-label={label} aria-expanded={!folded} aria-controls={controls} onclick={ontoggle}
		><ChevronRight /></button
	></Tip
>

<style>
	.fold :global(svg) {
		transform: rotate(90deg);
		transition: transform 120ms var(--ease-out);
	}
	.folded :global(svg) {
		transform: none;
	}
</style>
