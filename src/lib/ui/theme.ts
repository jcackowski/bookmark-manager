/**
 * The app's theme, kept per device in localStorage. static/theme-init.js puts it on the page, before the first paint
 * and on every `storage` event, so its key and values match these.
 */

export const THEMES = ['system', 'light', 'dark'] as const;
export type Theme = (typeof THEMES)[number];

export const THEME_KEY = 'theme';

/** A kept value as a theme; anything else follows the system. */
export function themeFrom(value: string | null): Theme {
	return THEMES.find((t) => t === value) ?? 'system';
}

export function readTheme(): Theme {
	try {
		return themeFrom(localStorage.getItem(THEME_KEY));
	} catch {
		// Storage can be off (a private window).
		return 'system';
	}
}

/** Keeps the theme and shows it, here and in the app's other open pages. */
export function setTheme(theme: Theme): void {
	const newValue = theme === 'system' ? null : theme;
	try {
		if (newValue) localStorage.setItem(THEME_KEY, newValue);
		else localStorage.removeItem(THEME_KEY);
	} catch {
		// The choice just lasts for this visit.
	}
	// Browsers send this event to the other pages only, so this page gets its own.
	window.dispatchEvent(new StorageEvent('storage', { key: THEME_KEY, newValue }));
}
