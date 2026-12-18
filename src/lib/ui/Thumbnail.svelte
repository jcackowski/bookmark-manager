<script lang="ts">
	/**
	 * A bookmark's preview image, or the first letter of its site when it has none or the image won't load (some
	 * sites refuse other sites' pages). Decorative: the row's title says what it is.
	 */
	let { url, image }: { url: string; image: string } = $props();

	/** The image address that failed to load, so a new address gets a fresh try. */
	let failed = $state('');

	const letter = $derived.by(() => {
		try {
			return new URL(url).hostname.replace(/^www\./, '').charAt(0).toUpperCase() || '•';
		} catch {
			return '•';
		}
	});
</script>

<span class="thumb" aria-hidden="true">
	{#if image && failed !== image}
		<img src={image} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false" onerror={() => (failed = image)} />
	{:else}
		{letter}
	{/if}
</span>

<style>
	.thumb {
		display: grid;
		place-items: center;
		flex: none;
		width: 3.5rem;
		height: 3rem;
		overflow: hidden;
		border: 1px solid var(--line);
		border-radius: var(--radius);
		background: var(--surface-2);
		color: var(--text-2);
		font-family: var(--font-read);
		font-size: var(--step-1);
		font-weight: 600;
	}
	img {
		width: 100%;
		height: 100%;
		object-fit: cover;
	}
	@media (max-width: 479px) {
		.thumb {
			width: 2.75rem;
			height: 2.5rem;
		}
	}
	@media (max-width: 359px) {
		.thumb {
			width: 2.25rem;
			height: 2rem;
		}
	}
</style>
