import type { FolderIcon } from '#lib/core/types.ts';

/** The colors the plain folder icon can have. Each id has a `--folder-<id>` token (tokens.css). */
export const FOLDER_COLORS = [
	'red', 'orange', 'gold', 'yellow', 'lime', 'green', 'mint', 'teal', 'cyan', 'sky', 'blue',
	'indigo', 'lavender', 'purple', 'magenta', 'pink', 'rose', 'maroon', 'brown', 'olive', 'forest', 'navy', 'plum'
] as const;
export type FolderColor = (typeof FOLDER_COLORS)[number];

/** Where the builds serve the picture icons that scripts/folder-icons.mjs writes. */
export const ICONS_ROOT = '/folder-icons';

/** A picture icon as the index lists it: its file's name, what it's called, and more words to find it by. */
export type IndexIcon = [name: string, label: string, keywords: string];

/** Icons drawn in one style by one project, as the index lists them. A group's title is '' when it's the only one. */
export interface IconFamily {
	id: string;
	title: string;
	source: string;
	by: string;
	url: string;
	license: string;
	/** One image of all its icons for the icon picker, in rows of `columns`, in the order `groups` lists them. */
	sheet: { file: string; columns: number };
	/** The names of the icons shown first, in order. */
	picks: string[];
	groups: { title: string; icons: IndexIcon[] }[];
}

/** The icons of a family that the picker shows first, in order. */
export function pickedIcons(family: IconFamily): IndexIcon[] {
	const byName = new Map(family.groups.flatMap((g) => g.icons).map((i) => [i[0], i]));
	return family.picks.map((name) => byName.get(name)).filter((i) => i !== undefined);
}

/** Where an icon is on its family's sheet, as CSS background values for a square box. */
export interface Tile {
	url: string;
	size: string;
	position: string;
}

/** The tile of each of a family's icons, by name. */
export function tiles(family: IconFamily): Map<string, Tile> {
	const icons = family.groups.flatMap((g) => g.icons);
	const { file, columns } = family.sheet;
	const rows = Math.ceil(icons.length / columns);
	const url = `${ICONS_ROOT}/${file}`;
	const size = `${columns * 100}% ${rows * 100}%`;
	// A background's percentage position is a share of the room left over, so the last column and row are at 100%.
	const share = (n: number, of: number) => `${of > 1 ? (n / (of - 1)) * 100 : 0}%`;
	return new Map(icons.map(([name], i) => [name, { url, size, position: `${share(i % columns, columns)} ${share(Math.floor(i / columns), rows)}` }]));
}

/** The address of a folder's picture icon, or null when it has none. */
export function iconUrl(icon: FolderIcon | null): string | null {
	return icon?.kind === 'picture' ? `${ICONS_ROOT}/${icon.family}/${icon.name}.svg` : null;
}

/** The color of a folder's icon, or null for the default: also when it's a color this version doesn't have. */
export function iconColor(icon: FolderIcon | null): FolderColor | null {
	return icon?.kind === 'color' ? (FOLDER_COLORS.find((c) => c === icon.color) ?? null) : null;
}

export function sameIcon(a: FolderIcon | null, b: FolderIcon | null): boolean {
	if (!a || !b) return a === b;
	if (a.kind === 'color') return b.kind === 'color' && a.color === b.color;
	return b.kind === 'picture' && a.family === b.family && a.name === b.name;
}

const wordsIn = (s: string) => s.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
/** Whether every word typed starts a word of the text. */
const matches = (typed: string[], text: string) => {
	const words = wordsIn(text);
	return typed.every((t) => words.some((w) => w.startsWith(t)));
};

/** Whether what was typed matches a name, word by word. */
export function matchesName(query: string, name: string): boolean {
	return matches(wordsIn(query), name);
}

/** The colors whose names match what was typed. */
export function findColors(query: string): FolderColor[] {
	const typed = wordsIn(query);
	return FOLDER_COLORS.filter((c) => matches(typed, c));
}

/**
 * The icons that match what was typed, by family: those whose own name matches first, then those found by keyword or
 * group. At most `limit` in all; `more` says whether there were others. Families with no match are left out.
 */
export function findIcons(families: readonly IconFamily[], query: string, limit: number): { found: { family: IconFamily; icons: IndexIcon[] }[]; more: boolean } {
	const typed = wordsIn(query);
	const found: { family: IconFamily; icons: IndexIcon[] }[] = [];
	if (!typed.length) return { found, more: false };
	let room = limit;
	let more = false;
	for (const family of families) {
		const byName: IndexIcon[] = [];
		const byKeyword: IndexIcon[] = [];
		for (const g of family.groups) {
			for (const icon of g.icons) {
				if (matches(typed, icon[1])) byName.push(icon);
				else if (matches(typed, `${icon[1]} ${icon[2]} ${g.title}`)) byKeyword.push(icon);
			}
		}
		const all = [...byName, ...byKeyword];
		if (all.length > room) more = true;
		const icons = all.slice(0, room);
		room -= icons.length;
		if (icons.length) found.push({ family, icons });
	}
	return { found, more };
}
