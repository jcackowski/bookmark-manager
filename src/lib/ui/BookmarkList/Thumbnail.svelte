<script lang="ts">
	import { tileRatio } from './masonry.ts';

	/**
	 * A bookmark's preview image; else its site's icon, small in the middle of the tile; else the first letter of its
	 * site. Each falls back to the next when it's missing or won't load (some sites refuse other sites' pages).
	 * `shape` is the tile's: at the start of a row, a line of text tall (for the icon or letter alone), or across the top
	 * of a card, cropped to a height set before the image loads (`card`) or whole, in the image's own shape (`natural`).
	 * That shape is `ratio`, width over height, once it's known: `onshape` reports it as the image loads, or 0 when it
	 * won't. Decorative: the row's title says what it is.
	 */
	let {
		url,
		image,
		icon,
		shape = 'row',
		ratio,
		onshape
	}: {
		url: string;
		image: string;
		icon: string;
		shape?: 'row' | 'line' | 'card' | 'natural';
		ratio?: number;
		onshape?: (ratio: number) => void;
	} = $props();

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

<span class={['thumb', shape]} style:aspect-ratio={shape === 'natural' ? tileRatio(ratio) : undefined} aria-hidden="true">
	{#if showImage}
		<img
			class={{ whole: shape === 'natural' && ratio && ratio !== tileRatio(ratio) }}
			src={image}
			alt=""
			loading="lazy"
			decoding="async"
			referrerpolicy="no-referrer"
			draggable="false"
			onload={(e) => {
				const { naturalWidth: w, naturalHeight: h } = e.currentTarget as HTMLImageElement;
				if (w && h) onshape?.(w / h);
			}}
			onerror={() => {
				failedImage = image;
				onshape?.(0);
			}}
		/>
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
	/* Too tall for its tile, which stops at twice its width: shown whole inside it. */
	img.whole {
		object-fit: contain;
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
	.thumb.line {
		width: var(--space-6);
		height: var(--space-6);
		font-size: var(--step--1);
	}
	.line img.icon {
		width: 100%;
		height: 100%;
	}
	.thumb.card,
	.thumb.natural {
		position: relative;
		width: 100%;
		height: auto;
		/* It fills the top of the card, inside the card's border. */
		border: none;
		border-radius: calc(var(--radius) - 1px) calc(var(--radius) - 1px) 0 0;
	}
	.thumb.card {
		aspect-ratio: 16 / 9;
		font-size: var(--space-6);
	}
	:is(.card, .natural) img:not(.icon) {
		position: absolute;
		inset: 0;
	}
	.card img.icon {
		width: 3rem;
		height: 3rem;
	}
</style>
