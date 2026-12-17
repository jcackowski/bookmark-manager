import { defineBackground } from 'wxt/utils/define-background';
import { openSidePanelOnToolbarClick } from '../side-panel.ts';

export default defineBackground(() => {
	openSidePanelOnToolbarClick().catch((e) => console.error('Could not set the side panel to open from the toolbar.', e));
});
