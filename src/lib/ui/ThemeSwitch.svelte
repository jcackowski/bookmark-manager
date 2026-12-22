<script lang="ts">
	import Monitor from '@lucide/svelte/icons/monitor';
	import Moon from '@lucide/svelte/icons/moon';
	import Sun from '@lucide/svelte/icons/sun';
	import { readTheme, setTheme, THEME_KEY, themeFrom, THEMES, type Theme } from '#lib/ui/theme.ts';

	/** The theme as a row of radio buttons: System, Light and Dark. Choosing one shows it at once and keeps it on this device. */
	let { labelledby }: { /** The id of the heading that names the group. */ labelledby: string } = $props();

	const id = $props.id();
	let theme = $state(readTheme());

	const LABELS: Record<Theme, string> = { system: 'System', light: 'Light', dark: 'Dark' };
	const ICONS = { system: Monitor, light: Sun, dark: Moon };

	/** A change made here or in another of the app's open pages. */
	function onstorage(event: StorageEvent) {
		if (event.key === THEME_KEY || event.key === null) theme = themeFrom(event.newValue);
	}
</script>

<svelte:window {onstorage} />

<fieldset aria-labelledby={labelledby} aria-describedby="{id}-hint">
	<p id="{id}-hint" class="hint">System follows your device's light or dark setting. Your choice is kept on this device only.</p>
	<div class="options">
		{#each THEMES as t (t)}
			{@const Icon = ICONS[t]}
			<label>
				<input type="radio" name="{id}-theme" value={t} checked={theme === t} onchange={() => setTheme(t)} />
				<Icon />{LABELS[t]}
			</label>
		{/each}
	</div>
</fieldset>

<style>
	fieldset {
		min-width: 0;
		margin: 0;
		padding: 0;
		border: 0;
	}
	.hint {
		margin: 0 0 var(--space-3);
	}
	.options {
		display: grid;
		grid-template-columns: repeat(3, minmax(0, 1fr));
		max-width: 22rem;
		border: 1px solid var(--line);
		border-radius: var(--radius);
	}
	label {
		position: relative;
		display: flex;
		align-items: center;
		justify-content: center;
		gap: var(--space-2);
		min-height: var(--target);
		/* Over the row's own border, so the chosen one's outline replaces it. */
		margin: -1px;
		border: 1px solid transparent;
		border-radius: var(--radius);
		font-weight: 400;
		color: var(--text-2);
		cursor: pointer;
	}
	/* The radio covers its label unseen, so the whole label is its target. */
	input {
		position: absolute;
		inset: 0;
		width: 100%;
		height: 100%;
		min-height: 0;
		margin: 0;
		opacity: 0;
		cursor: pointer;
	}
	label:has(:checked) {
		border-color: var(--control);
		background: var(--surface-2);
		color: var(--text);
	}
	label:has(:focus-visible) {
		outline: 2px solid var(--focus);
		outline-offset: 2px;
	}
	@media (hover: hover) {
		label:hover {
			color: var(--text);
		}
	}
	/* High contrast mode draws every border, so the chosen one is filled instead. */
	@media (forced-colors: active) {
		label:has(:checked) {
			forced-color-adjust: none;
			background: SelectedItem;
			color: SelectedItemText;
		}
	}
</style>
