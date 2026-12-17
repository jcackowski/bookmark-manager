import { browser } from 'wxt/browser';

/**
 * Makes the toolbar button open the side panel. Kept in one place so Firefox, whose sidebar works differently,
 * can be handled here when it's taken up.
 */
export function openSidePanelOnToolbarClick(): Promise<void> {
	return browser.sidePanel.setPanelBehavior({ openPanelOnActionClick: true });
}
