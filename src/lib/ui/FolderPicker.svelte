<script lang="ts">
	import Check from '@lucide/svelte/icons/check';
	import ChevronDown from '@lucide/svelte/icons/chevron-down';
	import { Combobox } from 'bits-ui';

	/**
	 * Picks a folder by typing part of its path or from the list: a combobox, so a large tree doesn't mean scrolling a
	 * long dropdown. Typing filters the list; closing without a pick shows the chosen folder again.
	 */
	interface Props {
		/** The input's id, for its label. */
		id: string;
		/** The chosen folder's id. */
		value: string;
		/** Every folder that can be chosen, with its path as the label. */
		options: { id: string; label: string }[];
		onchange: (id: string) => void;
	}

	let { id, value, options, onchange }: Props = $props();

	let search = $state('');
	let open = $state(false);
	const items = $derived(options.map((o) => ({ value: o.id, label: o.label })));
	const chosenLabel = $derived(options.find((o) => o.id === value)?.label ?? '');
	/** The input's text: the chosen folder's path, or what is typed while searching. */
	let inputText = $derived(chosenLabel);
	const shown = $derived.by(() => {
		const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
		return options.filter((o) => words.every((w) => o.label.toLowerCase().includes(w)));
	});
</script>

<Combobox.Root
	type="single"
	{value}
	{items}
	bind:open
	inputValue={inputText}
	onValueChange={(v) => {
		if (v && v !== value) onchange(v);
	}}
	onOpenChangeComplete={(o) => {
		if (o) return;
		search = '';
		inputText = chosenLabel;
	}}
>
	<div class="control">
		<Combobox.Input
			{id}
			class="folder-input"
			autocomplete="off"
			oninput={(e) => (search = inputText = e.currentTarget.value)}
			onfocus={(e) => e.currentTarget.select()}
			onblur={() => {
				// Text left behind without the list open (it closes on its own otherwise): show the chosen folder again.
				if (open) return;
				search = '';
				inputText = chosenLabel;
			}}
		/>
		<Combobox.Trigger class="folder-trigger" aria-label="Show all folders" tabindex={-1} onpointerdown={() => (search = '')}><ChevronDown /></Combobox.Trigger>
	</div>
	<Combobox.Portal>
		<Combobox.Content class="folder-content" sideOffset={4}>
			<Combobox.Viewport class="folder-viewport">
				{#each shown as o (o.id)}
					<Combobox.Item class="folder-item" value={o.id} label={o.label}>
						{#snippet children({ selected })}
							<span class="folder-name">{o.label}</span>
							{#if selected}<Check class="folder-check" aria-hidden="true" />{/if}
						{/snippet}
					</Combobox.Item>
				{:else}
					<p class="folder-empty">No folder matches "{search.trim()}".</p>
				{/each}
			</Combobox.Viewport>
		</Combobox.Content>
	</Combobox.Portal>
</Combobox.Root>

<style>
	.control {
		position: relative;
	}
	.control :global(.folder-input) {
		padding-right: calc(var(--target) + var(--space-1));
	}
	/* The pointer's way to the whole list; keyboard users open it with the arrow keys in the input. */
	.control :global(.folder-trigger) {
		position: absolute;
		top: 1px;
		right: 1px;
		bottom: 1px;
		width: var(--target);
		min-height: 0;
		padding: 0;
		border: none;
		background: none;
		color: var(--text-2);
	}
	.control :global(.folder-trigger:hover) {
		color: var(--text);
		background: var(--surface-2);
	}

	/* The list renders in a portal, so these rules are global. */
	:global(.folder-content) {
		z-index: 50;
		width: var(--bits-combobox-anchor-width);
		max-width: calc(100vw - 1rem);
		max-height: min(20rem, var(--bits-combobox-content-available-height));
		display: flex;
		flex-direction: column;
		/* The shadow doesn't show on a dark page, so dark gets an edge instead, as the menus do. */
		border: 1px solid light-dark(transparent, var(--line));
		border-radius: var(--radius-float);
		background: var(--surface);
		color: var(--text);
		box-shadow: var(--shadow-float);
		overflow: hidden;
	}
	:global(.folder-viewport) {
		padding: var(--space-1);
		overflow-y: auto;
	}
	:global(.folder-item) {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		min-height: var(--target);
		padding: 0 var(--space-3);
		border-radius: var(--radius);
		cursor: pointer;
		user-select: none;
	}
	:global(.folder-item[data-highlighted]) {
		background: var(--surface-2);
	}
	:global(.folder-name) {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	:global(.folder-check) {
		flex: none;
		color: var(--accent);
	}
	:global(.folder-empty) {
		margin: 0;
		padding: var(--space-2) var(--space-3);
		color: var(--text-2);
		font-size: var(--step--1);
	}
</style>
