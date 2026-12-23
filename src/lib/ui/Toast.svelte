<script lang="ts">
	import Bookmark from '@lucide/svelte/icons/bookmark';
	import Check from '@lucide/svelte/icons/check';
	import Copy from '@lucide/svelte/icons/copy';
	import FolderInput from '@lucide/svelte/icons/folder-input';
	import Info from '@lucide/svelte/icons/info';
	import RefreshCw from '@lucide/svelte/icons/refresh-cw';
	import RotateCcw from '@lucide/svelte/icons/rotate-ccw';
	import Tag from '@lucide/svelte/icons/tag';
	import Trash2 from '@lucide/svelte/icons/trash-2';
	import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
	import X from '@lucide/svelte/icons/x';
	import Tip from '#lib/ui/Tip.svelte';
	import { spoken, type Toast, type ToastKind, type ToastState } from '#lib/ui/toast.svelte.ts';

	/**
	 * Shows the current toast at the bottom of the window: in the left corner side by side, centred in narrow windows.
	 * Every one is laid out alike: an icon, a small heading saying what happened, under it the thing it happened to (cut
	 * to one line) or a sentence more, then its action and Dismiss.
	 * The status region is always there, so screen readers hear each new message. A passing toast goes after a while,
	 * but not while the pointer is over it or focus is inside it; one that stays goes only when it's dismissed.
	 */
	/** `raised`: a floating batch panel is showing at the bottom, so the toast sits above it. */
	let { toasts, raised = false }: { toasts: ToastState; raised?: boolean } = $props();

	const SHOW_MS = 8000;
	const ICONS: Record<ToastKind, typeof X> = {
		trash: Trash2,
		moved: FolderInput,
		restored: RotateCcw,
		saved: Bookmark,
		tag: Tag,
		copied: Copy,
		done: Check,
		info: Info,
		problem: TriangleAlert,
		update: RefreshCw
	};
	/** The toast under the pointer or holding focus, by id, so the next one starts unheld. */
	let held = $state<number | null>(null);

	/** Runs the toast's action. A passing toast goes first; one that stays is still there if the action can't finish. */
	function act(t: Toast) {
		if (t !== toasts.staying) toasts.dismiss(t.id);
		t.action?.run();
	}

	$effect(() => {
		const t = toasts.current;
		if (!t || held === t.id) return;
		const timer = setTimeout(() => toasts.dismiss(t.id), SHOW_MS);
		return () => clearTimeout(timer);
	});
</script>

<div class="visually-hidden" role="status">
	{#each toasts.said ? [toasts.said] : [] as t (t.id)}
		<p>{spoken(t)}</p>
	{/each}
</div>

<div class={['region', raised && 'raised']}>
	<!-- Keyed by id: each new toast is a fresh element (and animates in), and `t` stays the toast it was made for. -->
	{#each toasts.shown ? [toasts.shown] : [] as t (t.id)}
		{@const Icon = ICONS[t.kind]}
		<!-- svelte-ignore a11y_no_static_element_interactions -->
		<div
			class="toast"
			onpointerenter={() => (held = t.id)}
			onpointerleave={() => (held = null)}
			onfocusin={() => (held = t.id)}
			onfocusout={(e) => !e.currentTarget.contains(e.relatedTarget as Node) && (held = null)}
		>
			<Icon />
			<div class="message">
				<p class="label">{t.label}</p>
				{#if t.item}<p class="item" dir="auto" title={t.item}>{t.item}</p>{/if}
				{#if t.text}<p>{t.text}</p>{/if}
			</div>
			{#if t.action}
				<button type="button" class="action" onclick={() => act(t)}>{t.action.label}</button>
			{/if}
			<Tip text="Dismiss"><button
				type="button"
				class="close"
				aria-label="Dismiss"
				onclick={() => toasts.dismiss(t.id)}><X /></button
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
	@media (min-width: 680px) {
		.region {
			justify-content: flex-start;
		}
	}
	/* Above the batch panel: its height (a button and its padding), the gaps around it and the pane's own padding. */
	.region.raised {
		bottom: calc(var(--target) + 2 * var(--space-1) + 2 * var(--space-4) + var(--space-3));
	}
	.toast {
		display: flex;
		align-items: center;
		gap: var(--space-2);
		width: min(26rem, 100%);
		padding: var(--space-2) var(--space-2) var(--space-2) var(--space-4);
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
		margin-left: var(--space-1);
		overflow-wrap: anywhere;
	}
	.message p {
		margin: 0;
	}
	.message .label {
		font-size: var(--step--1);
		font-weight: 600;
	}
	.item {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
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
		flex: none;
		font-weight: 600;
	}
	.close {
		flex: none;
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
