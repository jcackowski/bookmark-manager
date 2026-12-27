import { browser } from 'wxt/browser';
import type { PanelRequest } from '#lib/platform.ts';

/*
 * How the right-click menu and the shortcuts tell the side panel they opened what to show: a note in session storage,
 * one per window, which the panel takes when it opens and watches while it's open. A panel opened by the same click
 * may start before or after the note is written, so it does both.
 */

const key = (windowId: number) => `panel-request-${windowId}`;

/** Leaves a request for the side panel in `windowId`. */
export async function requestPanel(windowId: number, request: PanelRequest): Promise<void> {
	// The time makes each note new, so asking for the same thing twice still tells an open panel.
	await browser.storage.session.set({ [key(windowId)]: { ...request, at: Date.now() } });
}

/** Calls `onRequest` with each request left for this window, taking each one so it's shown once. */
export function watchRequests(onRequest: (request: PanelRequest) => void): () => void {
	let windowKey: string | null = null;
	let stopped = false;
	/** The last note shown, by its time: the first read and a change can both find the same note. */
	let shownAt = 0;
	const take = async (k: string) => {
		const note = (await browser.storage.session.get(k))[k] as (PanelRequest & { at: number }) | undefined;
		if (!note || stopped || note.at === shownAt) return;
		shownAt = note.at;
		await browser.storage.session.remove(k);
		const { at: _, ...request } = note;
		onRequest(request as PanelRequest);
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
