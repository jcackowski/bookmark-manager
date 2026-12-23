<script lang="ts">
	/**
	 * A bookmark's title as a text box, labelled by the caller (`id`). It shows your own title, else the page's (else its
	 * address). Your own title replaces the page's; while there is one, the page's shows under the box, with a button to
	 * go back to it. Enter or leaving the box saves, an empty box means the page's title, and Escape puts back what was
	 * there before typing (a second Escape reaches the pane). The box grows to fit the whole title; a title is one line,
	 * so pasted line breaks become spaces.
	 */
	interface Props {
		id: string;
		/** Your own title; '' while the page's is used. */
		title: string;
		pageTitle: string;
		url: string;
		/** A new title of your own; '' goes back to the page's. */
		onchange: (title: string) => void;
	}

	let { id, title, pageTitle, url, onchange }: Props = $props();

	/** While the box has focus, what's typed in it; otherwise the box follows the bookmark. */
	let draft = $state('');
	let focused = $state(false);

	const own = $derived(title.trim());
	/** What shows without a title of your own: the page's title, else its address. */
	const original = $derived(pageTitle.trim() || url);
	const shown = $derived(own || original);

	/** Makes the box as tall as its text, borders included. */
	function fit(el: HTMLTextAreaElement) {
		el.style.height = 'auto';
		el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
	}

	/** Saves what's typed, if it changes the title; the box then shows the title as saved. */
	function commit() {
		// Line breaks pasted in become spaces: a title is one line.
		const t = draft.replace(/\s*[\r\n]+\s*/g, ' ').trim();
		const next = t === original ? '' : t;
		if (next !== own) onchange(next);
		draft = next || original;
	}

	function useOriginal() {
		onchange('');
		draft = original;
	}
</script>

<div class="title-field">
	<textarea
		{id}
		class="title-input"
		data-title-input
		value={focused ? draft : shown}
		autocomplete="off"
		enterkeyhint="done"
		rows="1"
		{@attach (el) => {
			// Fitted again whenever the text shown changes, typed or not.
			void (focused ? draft : shown);
			fit(el);
		}}
		onfocus={() => {
			draft = shown;
			focused = true;
		}}
		oninput={(e) => (draft = e.currentTarget.value)}
		onblur={() => {
			commit();
			focused = false;
		}}
		onkeydown={(e) => {
			if (e.key === 'Enter') {
				e.preventDefault();
				commit();
			} else if (e.key === 'Escape' && draft !== shown) {
				// Only the typing is undone: the edit pane around it stays open.
				e.preventDefault();
				draft = shown;
			}
		}}
	></textarea>
	{#if own && original}
		<p class="original">{pageTitle.trim() ? "Page's title" : 'Address'}: {original}</p>
		<button type="button" class="use-original" onclick={useOriginal}>{pageTitle.trim() ? "Use the page's title" : 'Use the address'}</button>
	{/if}
</div>

<style>
	.title-field {
		min-width: 0;
	}
	/* A text box like the others, growing with the title so a long one can be read and edited whole. */
	.title-input {
		display: block;
		width: 100%;
		/* One line is as tall as the inputs around it, its text centred as theirs is. */
		min-height: 0;
		padding-block: max(var(--space-1), calc((var(--target) - 1lh - 2px) / 2));
		resize: none;
		overflow: hidden;
	}
	.original {
		margin: var(--space-1) 0 0;
		color: var(--text-2);
		font-size: var(--step--1);
		overflow-wrap: anywhere;
	}
	.use-original {
		margin-left: calc(-1 * var(--space-2));
		padding-inline: var(--space-2);
		border-color: transparent;
		background: none;
		color: var(--text-2);
		font-size: var(--step--1);
	}
	/* Touch screens keep :hover after a tap, so the shading only comes with a real hover. */
	.use-original:hover {
		background: none;
	}
	@media (hover: hover) {
		.use-original:hover {
			background: var(--surface-2);
			color: var(--text);
		}
	}
</style>
