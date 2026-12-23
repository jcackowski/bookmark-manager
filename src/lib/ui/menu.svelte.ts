import type { Component } from 'svelte';
import { createContext } from 'svelte';
import type { Anchor } from '#lib/ui/place.ts';

/**
 * One choice in a menu. An item with `items` opens a submenu; one with `checked` is one of a set of choices, or with
 * `toggle` an option that's on or off by itself.
 */
export interface MenuItem {
	label: string;
	icon?: Component;
	run?: () => void;
	items?: MenuEntry[];
	checked?: boolean;
	toggle?: boolean;
	/** Leaves the menu open after it's chosen, for options people set several of at once. */
	keepOpen?: boolean;
	/** Can't be chosen now; it stays in view, and can be reached, so people can see it's there. */
	disabled?: boolean;
	danger?: boolean;
}

/** Items under a heading of their own. */
export interface MenuGroup {
	group: string;
	items: MenuItem[];
}

export type MenuEntry = MenuItem | MenuGroup | 'separator';

export interface MenuRequest {
	/** What the menu is for, for screen readers ("Actions for Recipes"). */
	label: string;
	items: MenuEntry[];
	at: Anchor;
	/** Where focus goes back to when the menu closes. */
	trigger: HTMLElement;
	/** Opened from the keyboard: no opening animation. */
	keyboard: boolean;
}

/** The one menu open in the app, if any. Every trigger (right-click, "…", long press, the keyboard) opens it here. */
export class MenuState {
	current = $state.raw<MenuRequest | null>(null);

	/** Opens a menu, unless one is already open for the same trigger (a long press that also fires a contextmenu). */
	open(request: MenuRequest): void {
		if (this.current?.trigger === request.trigger) return;
		this.current = request;
	}

	/**
	 * Closes the menu, putting focus back on its trigger unless the person clicked somewhere else. After a choice made
	 * with a pointer (`ring` false), the trigger gets focus without a focus ring.
	 */
	close(returnFocus: boolean, ring = true): void {
		const trigger = this.current?.trigger;
		this.current = null;
		if (returnFocus && trigger?.isConnected) trigger.focus({ focusVisible: ring } as FocusOptions);
	}

	isOpenFor(trigger: HTMLElement): boolean {
		return this.current?.trigger === trigger;
	}
}

export const [getMenu, setMenu] = createContext<MenuState>();
