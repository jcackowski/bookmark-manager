// Measures WCAG contrast for the token pairs the UI uses, in light and dark mode.
// Usage: node scripts/contrast.mjs [--json | --quiet]   (--quiet prints only failures; npm run check uses it)
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/lib/styles/tokens.css', import.meta.url), 'utf8');

// A colour token is either one hex for both themes or light-dark(#light, #dark).
const light = {};
const dark = {};
for (const m of css.matchAll(/--([\w-]+):\s*(?:(#[0-9a-f]{6})|light-dark\(\s*(#[0-9a-f]{6})\s*,\s*(#[0-9a-f]{6})\s*\))/gi)) {
	const [, name, both, l, d] = m;
	light[name] = (both ?? l).toLowerCase();
	dark[name] = (both ?? d).toLowerCase();
}

function lum(hex) {
	const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
	const f = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
	return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}
function ratio(a, b) {
	const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
	return (x + 0.05) / (y + 0.05);
}

// [foreground, background, minimum, what it is]
const PAIRS = [
	['text', 'bg', 4.5, 'text on the page'],
	['text', 'surface', 4.5, 'text on panels and buttons'],
	['text-2', 'bg', 4.5, 'secondary text on the page'],
	['text-2', 'surface', 4.5, 'secondary text on panels'],
	['accent-text', 'accent', 4.5, 'primary button label'],
	['accent', 'surface', 4.5, 'links on panels'],
	['accent', 'bg', 4.5, 'links on the page'],
	['danger', 'surface', 4.5, 'error text on panels'],
	['ok', 'surface', 4.5, 'success text on panels'],
	['control', 'surface', 3, 'control outlines on panels'],
	['control', 'bg', 3, 'control outlines on the page'],
	['focus', 'surface', 3, 'focus ring on panels'],
	['focus', 'bg', 3, 'focus ring on the page'],
	['text', 'surface-2', 4.5, 'selected row and hover'],
	['text-2', 'surface-2', 4.5, 'address on the selected row'],
	['accent', 'surface-2', 3, 'selected row bar and selected folder'],
	['focus', 'surface-2', 3, 'focus ring on the selected row'],
	['danger', 'bg', 4.5, 'error text on the page'],
	['danger', 'surface-2', 4.5, 'Move to Trash on a highlighted menu item'],
	['surface', 'text', 4.5, 'toast text and focus ring'],
	['ok', 'bg', 3, 'synced dot in the sidebar'],
	['ok', 'surface-2', 3, 'tick on the current folder in the folder chooser'],
	['warn', 'surface', 3, 'sign-in expired dot on panels'],
	['warn', 'bg', 3, 'sign-in expired dot in the sidebar'],
	['warn', 'surface-2', 3, 'sign-in expired dot on a hovered sync button'],
	['control', 'surface-2', 3, 'sync off ring on a hovered sync button']
];

// Every color a folder's icon can have, on the sidebar, on panels and on a hovered or selected row.
for (const name of Object.keys(light).filter((n) => n.startsWith('folder-'))) {
	for (const bg of ['bg', 'surface', 'surface-2']) PAIRS.push([name, bg, 3, 'folder icon']);
}

const rows = [];
for (const [mode, t] of [['light', light], ['dark', dark]]) {
	for (const [fg, bg, min, what] of PAIRS) {
		const r = ratio(t[fg], t[bg]);
		rows.push({ mode, fg, bg, fgHex: t[fg], bgHex: t[bg], ratio: Math.round(r * 100) / 100, min, pass: r >= min, what });
	}
}

if (process.argv.includes('--json')) {
	console.log(JSON.stringify(rows, null, 2));
} else {
	const quiet = process.argv.includes('--quiet');
	for (const r of rows) {
		if (quiet && r.pass) continue;
		console.log(`${r.pass ? 'PASS' : 'FAIL'}  ${r.mode.padEnd(5)}  ${r.ratio.toFixed(2).padStart(5)}:1 (min ${r.min})  ${r.fg} on ${r.bg}  ${r.what}`);
	}
	const failed = rows.filter((r) => !r.pass).length;
	console.log(failed ? `\n${failed} pair(s) fail` : '\nAll pairs pass');
	process.exitCode = failed ? 1 : 0;
}
