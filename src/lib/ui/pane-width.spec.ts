import { describe, expect, it } from 'vitest';
import { EDIT_PANE, editMax, fitWidth, LIST_MIN, SIDEBAR, sidebarMax } from '#lib/ui/pane-width.svelte.ts';

describe('sidebar width', () => {
	it('allows up to 40% of the window', () => {
		expect(sidebarMax(1440)).toBe(576);
		expect(fitWidth(900, SIDEBAR.min, sidebarMax(1440))).toBe(576);
	});

	it('never goes below the minimum, even in a narrow window', () => {
		expect(fitWidth(120, SIDEBAR.min, sidebarMax(1440))).toBe(SIDEBAR.min);
		expect(sidebarMax(400)).toBe(SIDEBAR.min);
		expect(fitWidth(300, SIDEBAR.min, sidebarMax(400))).toBe(SIDEBAR.min);
	});

	it('keeps a width that fits', () => {
		expect(fitWidth(312.4, SIDEBAR.min, sidebarMax(1440))).toBe(312);
	});
});

describe('edit pane width', () => {
	it('allows up to half the window in a wide one', () => {
		expect(editMax(1440, 288)).toBe(720);
	});

	it('leaves the list its room beside a wide sidebar', () => {
		expect(editMax(1100, 400)).toBe(1100 - 400 - LIST_MIN);
	});

	it('never goes below the minimum when the window is tight', () => {
		expect(editMax(1000, 400)).toBe(EDIT_PANE.min);
		expect(fitWidth(600, EDIT_PANE.min, editMax(1000, 400))).toBe(EDIT_PANE.min);
	});
});
