import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { THEME_KEY, themeFrom } from '#lib/ui/theme.ts';

const script = readFileSync('static/theme-init.js', 'utf8');

/** Runs static/theme-init.js on a stand-in page, with `kept` in storage. */
function page(kept: string | null, storageOff = false) {
	const dataset: { theme?: string } = {};
	const metas = ['light', 'dark'].map((scheme) => ({ dataset: { scheme }, media: `(prefers-color-scheme: ${scheme})` }));
	let heard: (event: { key: string | null; newValue: string | null }) => void = () => {};
	const storage = {
		getItem(key: string) {
			if (storageOff) throw new Error('Storage is off');
			return key === THEME_KEY ? kept : null;
		}
	};
	new Function('document', 'localStorage', 'addEventListener', script)(
		{ documentElement: { dataset }, querySelectorAll: () => metas },
		storage,
		(_: string, listener: typeof heard) => (heard = listener)
	);
	return { dataset, media: () => metas.map((m) => m.media), send: (key: string | null, newValue: string | null) => heard({ key, newValue }) };
}

const SYSTEM = ['(prefers-color-scheme: light)', '(prefers-color-scheme: dark)'];

describe('theme', () => {
	it('keeps a theme it offers, and follows the system for anything else', () => {
		expect(themeFrom('dark')).toBe('dark');
		expect(themeFrom('light')).toBe('light');
		expect(themeFrom('nonsense')).toBe('system');
		expect(themeFrom(null)).toBe('system');
	});
});

describe('theme-init.js', () => {
	it('puts a kept theme on the page as it loads, with its theme-color', () => {
		const dark = page('dark');
		expect(dark.dataset.theme).toBe('dark');
		expect(dark.media()).toEqual(['not all', 'all']);
		expect(page('light').media()).toEqual(['all', 'not all']);
	});

	it('follows the system with nothing kept, an unknown value, or storage off', () => {
		for (const p of [page(null), page('nonsense'), page('dark', true)]) {
			expect(p.dataset).toEqual({});
			expect(p.media()).toEqual(SYSTEM);
		}
	});

	it('follows a change, and goes back to the system when the choice is removed or storage is cleared', () => {
		const p = page(null);
		p.send(THEME_KEY, 'dark');
		expect(p.dataset.theme).toBe('dark');
		p.send('sidebar', 'light');
		expect(p.dataset.theme).toBe('dark');
		p.send(THEME_KEY, null);
		expect(p.dataset).toEqual({});
		expect(p.media()).toEqual(SYSTEM);
		p.send(THEME_KEY, 'light');
		p.send(null, null);
		expect(p.dataset).toEqual({});
	});
});
