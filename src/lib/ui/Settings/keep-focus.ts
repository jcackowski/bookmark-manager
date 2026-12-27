import { tick } from 'svelte';

/** Runs an action whose button goes away with it, and moves focus to `panel` when that leaves it nowhere. */
export async function keepingFocus(panel: () => HTMLElement | undefined, run: () => Promise<void>): Promise<void> {
	const done = run();
	const refocus = async () => {
		await tick();
		if (document.activeElement === document.body) panel()?.focus({ preventScroll: true });
	};
	await refocus();
	await done;
	await refocus();
}
