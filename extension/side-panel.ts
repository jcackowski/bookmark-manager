import { browser } from 'wxt/browser';

/*
 * The side panel, opened only through these helpers, so Firefox's sidebar (which works differently) can be handled
 * here when it is taken up.
 */

/** Makes the toolbar button open the side panel. */
export function openSidePanelOnToolbarClick(): Promise<void> {
	return browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
}

/** Opens the side panel in a window. Must run straight from a user action (a shortcut, a menu click), before any await. */
export function openSidePanel(windowId: number): Promise<void> {
	return browser.sidePanel.open({ windowId });
}
