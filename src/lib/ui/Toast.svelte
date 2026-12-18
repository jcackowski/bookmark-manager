<script lang="ts">
	import Tip from '#lib/ui/Tip.svelte';
	import X from '@lucide/svelte/icons/x';
	import type { Toast, ToastState } from '#lib/ui/toast.svelte.ts';

	/**
	 * Shows the current toast at the bottom of the window. The status region is always there, so screen readers hear
	 * each new message. A toast goes after a while, but not while the pointer is over it or focus is inside it.
	 */
	/** `raised`: a floating batch panel is showing at the bottom, so the toast sits above it. */
	let { toasts, raised = false }: { toasts: ToastState; raised?: boolean } = $props();

	const SHOW_MS = 8000;
	let held = $state(false);

	/** Runs the toast's action. The toast is read before it's dismissed, since dismissing clears it. */
	function act(t: Toast) {
		const run = t.action?.run;
		toasts.dismiss(t.id);
		held = false;
		run?.();
	}

	$effect(() => {
		const t = toasts.current;
		if (!t || held) return;
		const timer = setTimeout(() => toasts.dismiss(t.id), SHOW_MS);
		return () => clearTimeout(timer);
	});
</script>

<div class={['region', raised && 'raised']} role="status">
	<!-- Keyed by id: each new toast is a fresh element (and animates in), and `t` stays the toast it was made for. -->
	{#each toasts.current ? [toasts.current] : [] as t (t.id)}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="toast"
			onpointerenter={() => (held = true)}
			onpointerleave={() => (held = false)}
			onfocusin={() => (held = true)}
			onfocusout={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && (held = false)}
		>
			<span class="message">{t.message}</span>
			{#if t.action}
				<button type="button" class="action" onclick={() => act(t)}>{t.action.label}</button>
			{/if}
			<Tip text="Dismiss"><button
				type="button"
				class="close"
				aria-label="Dismiss"
				onclick={() => {
					toasts.dismiss(t.id);
					held = false;
				}}><X /></button
			></Tip
			>
		</div>
	{/each}
</div>

<style>
	.region {
		position: fixed;
		inset: auto 0 var(--space-4);
		display: flex;
		justify-content: center;
		padding: 0 var(--space-4);
		pointer-events: none;
		z-index: 10;
	}
	/* Above the batch panel: its height (a button and its padding) and the gap below it. */
	.region.raised {
		bottom: calc(var(--target) + 2 * var(--space-1) + 2 * var(--space-4));
	}
	.toast {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		max-width: 32rem;
		padding: var(--space-1) var(--space-1) var(--space-1) var(--space-4);
		border-radius: var(--radius-float);
		background: var(--text);
		color: var(--surface);
		box-shadow: var(--shadow-float);
		pointer-events: auto;
		transition:
			opacity 200ms var(--ease-out),
			translate 200ms var(--ease-out);
		@starting-style {
			opacity: 0;
			translate: 0 var(--space-2);
		}
	}
	.message {
		flex: 1;
		min-width: 0;
		overflow-wrap: anywhere;
	}
	.toast button {
		border: none;
		background: none;
		color: inherit;
		outline-color: var(--surface);
	}
	.toast button:hover {
		background: color-mix(in srgb, var(--surface) 15%, transparent);
	}
	.action {
		font-weight: 600;
	}
	.close {
		padding: 0;
		width: var(--target);
	}
	@media (prefers-reduced-motion: reduce) {
		.toast {
			transition: opacity 200ms var(--ease-out);
			@starting-style {
				translate: none;
			}
		}
	}
</style>
