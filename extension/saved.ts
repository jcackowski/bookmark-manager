import { browser } from 'wxt/browser';
import type { BrowserSave } from '#lib/platform.ts';

/*
 * How a save from the right-click menu or the shortcut reaches the side panel it opened: a note in session storage,
 * one per window, which the panel takes when it opens and watches while it's open. A panel opened by the save may
 * start before or after the note is written, so it does both.
 */

const key = (windowId: number) => `browser-save-${windowId}`;

/** Leaves a note of a save for the side panel in `windowId`. */
export async function noteSave(windowId: number, save: BrowserSave): Promise<void> {
	// The time makes each note new, so saving the same page twice still tells an open panel.
	await browser.storage.session.set({ [key(windowId)]: { ...save, at: Date.now() } });
}

/** Calls `onSave` with each note left for this window, taking each one so it's shown once. */
export function watchSaves(onSave: (save: BrowserSave) => void): () => void {
	let windowKey: string | null = null;
	let stopped = false;
	/** The last note shown, by its time: the first read and a change can both find the same note. */
	let shownAt = 0;
	const take = async (k: string) => {
		const note = (await browser.storage.session.get(k))[k] as (BrowserSave & { at: number }) | undefined;
		if (!note || stopped || note.at === shownAt) return;
		shownAt = note.at;
		await browser.storage.session.remove(k);
		const { at: _, ...save } = note;
		onSave(save as BrowserSave);
	};
	const changed = (changes: Record<string, { newValue?: unknown }>, area: string) => {
		if (area === 'session' && windowKey && changes[windowKey]?.newValue) void take(windowKey);
	};
	browser.storage.onChanged.addListener(changed);
	void browser.windows.getCurrent().then((w) => {
		if (w.id === undefined || stopped) return;
		windowKey = key(w.id);
		void take(windowKey);
	});
	return () => {
		stopped = true;
		browser.storage.onChanged.removeListener(changed);
	};
}
