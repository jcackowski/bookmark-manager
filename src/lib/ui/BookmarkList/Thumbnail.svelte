<script lang="ts">
	/**
	 * A bookmark's preview image; else its site's icon, small in the middle of the tile; else the first letter of its
	 * site. Each falls back to the next when it's missing or won't load (some sites refuse other sites' pages).
	 * `small` is a tile the size of a line of text, for the icon or letter alone. Decorative: the row's title says what it is.
	 */
	let { url, image, icon, small = false }: { url: string; image: string; icon: string; small?: boolean } = $props();

	/** The addresses that failed to load, so a new address gets a fresh try. */
	let failedImage = $state('');
	let failedIcon = $state('');

	const showImage = $derived(!!image && failedImage !== image);
	const showIcon = $derived(!showImage && !!icon && failedIcon !== icon);

	const letter = $derived.by(() => {
		try {
			return new URL(url).hostname.replace(/^www\./, '').charAt(0).toUpperCase() || '•';
		} catch {
			return '•';
		}
	});
</script>

<span class={['thumb', small && 'small']} aria-hidden="true">
	{#if showImage}
		<img src={image} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false" onerror={() => (failedImage = image)} />
	{:else if showIcon}
		<img class="icon" src={icon} alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false" onerror={() => (failedIcon = icon)} />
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
	/* Icons are small and often low-resolution, so they keep their shape at about half the tile, never stretched, on a
	   light plate so a dark icon still shows in the dark theme. */
	img.icon {
		box-sizing: border-box;
		width: 60%;
		height: 60%;
		padding: 2px;
		border-radius: var(--radius);
		background: var(--icon-plate);
		object-fit: contain;
	}
	@container bookmarks (max-width: 479px) {
		.thumb {
			width: 2.75rem;
			height: 2.5rem;
		}
	}
	@container bookmarks (max-width: 359px) {
		.thumb {
			width: 2.25rem;
			height: 2rem;
		}
	}
	.thumb.small {
		width: var(--space-6);
		height: var(--space-6);
		font-size: var(--step--1);
	}
	.small img.icon {
		width: 100%;
		height: 100%;
	}
</style>
