// Writes the picture icons folders can have, from the icon packages in devDependencies, into both builds' static
// files: folder-icons/<family>/<name>.svg (what folders show), folder-icons/sheets/ (one image of each family, for the
// icon picker), folder-icons/index.json (what the icon picker lists and searches) and
// folder-icons/CREDITS.txt. The output is gitignored; `npm install` runs this, and `npm run icons` runs it again after
// a change here. To offer a family, add an entry to FAMILIES; to stop, remove it (folders that used it show the plain
// folder icon).
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import sharp from 'sharp';

const require = createRequire(import.meta.url);
const read = (path) => JSON.parse(readFileSync(require.resolve(path), 'utf8'));
const OUT = ['../static/folder-icons/', '../extension/public/folder-icons/'].map((d) => new URL(d, import.meta.url));

/** "aid-kit" as "Aid kit". */
const words = (name) => {
	const s = name.replaceAll('-', ' ');
	return s[0].toUpperCase() + s.slice(1);
};
const byLabel = (a, b) => a.label.localeCompare(b.label, 'en', { numeric: true });

/*
 * Each family's `icons(set)` returns the icons offered as { name, label, keywords, group, from }: `name` is the file
 * name kept in folder records, so it must stay the same, and `from` is the icon's name in the package when it differs.
 * Groups show in the order they first appear.
 */

/** Emoji in the standard order, without the skin-tone variants, with the keywords people search emoji by. */
function emoji() {
	const known = new Map(read('emojibase-data/en/data.json').map((e) => [e.hexcode.toLowerCase().replaceAll('-fe0f', ''), e]));
	const { categories } = read('@iconify-json/fluent-emoji-flat/metadata.json');
	const groupOf = new Map(Object.entries(categories).flatMap(([group, names]) => names.map((n) => [n, group])));
	const groups = ['Smileys & Emotion', 'People & Body', 'Animals & Nature', 'Food & Drink', 'Travel & Places', 'Activities', 'Objects', 'Symbols', 'Flags'];
	const seen = new Set();
	const out = [];
	for (const [chars, name] of Object.entries(read('@iconify-json/fluent-emoji-flat/chars.json'))) {
		// The set draws this one on an opaque square.
		if (/1f3f[b-f]/.test(chars) || seen.has(name) || name === 'face-in-clouds') continue;
		seen.add(name);
		const e = known.get(chars.replaceAll('-fe0f', ''));
		out.push({ name, label: words(name), keywords: [e?.label, ...(e?.tags ?? [])].filter(Boolean).join(' '), group: groupOf.get(name) ?? 'Symbols', order: e?.order ?? Infinity });
	}
	return out.sort((a, b) => groups.indexOf(a.group) - groups.indexOf(b.group) || a.order - b.order);
}

/** Fluent UI draws each icon at several sizes: one of each, the one nearest the size folders show it at. */
function fluentUi(set) {
	const sizes = new Map();
	for (const key of Object.keys(set.icons)) {
		const [, name, size] = key.match(/^(.+)-(\d+)$/);
		sizes.set(name, [...(sizes.get(name) ?? []), Number(size)]);
	}
	return [...sizes].map(([name, all]) => ({ name, label: words(name), keywords: '', group: '', from: `${name}-${all.sort((a, b) => Math.abs(a - 24) - Math.abs(b - 24))[0]}` })).sort(byLabel);
}

/** Countries and territories, then parts of countries people know by flag, then a few others. */
function flags(set) {
	const region = new Intl.DisplayNames('en', { type: 'region', fallback: 'none' });
	const parts = { 'gb-eng': 'England', 'gb-sct': 'Scotland', 'gb-wls': 'Wales', 'gb-nir': 'Northern Ireland', 'ca-qc': 'Quebec', 'es-ct': 'Catalonia', 'es-pv': 'Basque Country', 'es-ga': 'Galicia', 'us-ak': 'Alaska', 'us-az': 'Arizona', 'us-ca': 'California', 'us-co': 'Colorado', 'us-dc': 'Washington, D.C.', 'us-fl': 'Florida', 'us-hi': 'Hawaii', 'us-nm': 'New Mexico', 'us-tx': 'Texas' };
	const others = { 'european-union': 'European Union', 'united-nations': 'United Nations', earth: 'Earth', olympics: 'Olympics', pirate: 'Pirate', checkered: 'Checkered flag', lgbt: 'Rainbow', 'lgbt-progress': 'Progress pride', 'lgbt-transgender': 'Transgender pride' };
	const has = (n) => n in set.icons;
	const countries = Object.keys(set.icons)
		// Two-letter codes in current use: a retired one (su, dd) stands for another code today.
		.filter((n) => /^[a-z]{2}$/.test(n) && !['eu', 'un', 'xx'].includes(n) && region.of(n.toUpperCase()) && Intl.getCanonicalLocales(`und-${n}`)[0] === `und-${n.toUpperCase()}`)
		.map((name) => ({ name, label: region.of(name.toUpperCase()), keywords: `${name} country`, group: 'Countries' }))
		.sort(byLabel);
	const listed = (o, group) => Object.entries(o).filter(([n]) => has(n)).map(([name, label]) => ({ name, label, keywords: '', group }));
	return [...countries, ...listed(parts, 'Regions'), ...listed(others, 'Other flags')];
}

/** Technology logos on tiles: the dark tile where there's a choice of two, as it shows on both themes' panels. */
const logos = (set) =>
	Object.keys(set.icons)
		.filter((k) => !k.endsWith('-light'))
		.map((from) => ({ from, name: from.replace(/-dark$/, ''), label: words(from.replace(/-dark$/, '')), keywords: 'logo', group: '' }))
		.sort(byLabel);

const plain = (set) =>
	Object.keys(set.icons)
		.map((name) => ({ name, label: words(name), keywords: '', group: '' }))
		.sort(byLabel);

/** The icons the picker shows of each family before "Show all": ones that suit folders and show on
 * both themes' panels, in this order. */
const PICKS = {
	emoji: 'briefcase house money-bag credit-card receipt chart-increasing airplane world-map camping mountain beach-with-umbrella automobile fork-and-knife cooking hot-beverage pizza red-apple seedling books trophy light-bulb memo newspaper calendar laptop video-game clapper-board guitar camera artist-palette shopping-cart hammer-and-wrench stethoscope soccer-ball dog-face star',
	classic: 'home briefcase calculator calendar contacts document folder library reading graduation-cap news idea music film camera gallery shop phone money-transfer bar-chart settings lock support globe',
	modern: 'home building building-store briefcase calendar mail book library notebook news lightbulb bookmark code database cloud bot chat people camera headphones food gift heart star',
	flags: 'us gb ca mx br fr de es it nl ie se pl ua tr jp kr cn in au nz za european-union united-nations',
	tech: 'github git vscode javascript typescript html css react svelte vuejs nodejs python rust golang java docker kubernetes aws cloudflare linux apple windows figma postgresql'
};

/** The families, in the order the picker shows them. `id` is kept in folder records, so it must stay the same. */
const FAMILIES = [
	{ id: 'emoji', title: 'Emoji', source: 'Fluent Emoji', pack: 'fluent-emoji-flat', icons: emoji },
	{ id: 'classic', title: 'Classic', source: 'Flat Color Icons', pack: 'flat-color-icons', icons: plain },
	{ id: 'modern', title: 'Modern', source: 'Fluent UI System Icons', pack: 'fluent-color', icons: fluentUi },
	{ id: 'flags', title: 'Flags', source: 'Circle Flags', pack: 'circle-flags', icons: flags },
	{ id: 'tech', title: 'Tech', source: 'Skill Icons', pack: 'skill-icons', icons: logos }
];

/** An icon as a file of its own, square, with the picture centred. */
function svg(set, name) {
	const i = set.icons[name];
	const w = i.width ?? set.width ?? 16;
	const h = i.height ?? set.height ?? 16;
	const side = Math.max(w, h);
	const x = (i.left ?? 0) - (side - w) / 2;
	const y = (i.top ?? 0) - (side - h) / 2;
	return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="${x} ${y} ${side} ${side}">${i.body}</svg>`;
}

/** A sheet's tiles: their size in pixels (24 CSS pixels on a 2.7x screen), the clear edge that keeps neighbours out, and how many to a row. */
const TILE = 64;
const EDGE = 1;
const COLUMNS = 40;

/** One WebP of a family's pictures, in rows of COLUMNS. */
async function sheet(pictures) {
	const side = TILE - 2 * EDGE;
	const clear = '#0000';
	const tiles = await Promise.all(
		pictures.map(async (picture, i) => ({
			input: await sharp(Buffer.from(picture)).resize(side, side, { fit: 'contain', background: clear }).png().toBuffer(),
			left: (i % COLUMNS) * TILE + EDGE,
			top: Math.floor(i / COLUMNS) * TILE + EDGE
		}))
	);
	const size = { width: COLUMNS * TILE, height: Math.ceil(pictures.length / COLUMNS) * TILE };
	return sharp({ create: { ...size, channels: 4, background: clear } }).composite(tiles).webp({ quality: 90 }).toBuffer();
}

for (const out of OUT) {
	rmSync(out, { recursive: true, force: true });
	mkdirSync(new URL('sheets/', out), { recursive: true });
}

const index = [];
let credits = 'The pictures in this folder come from these projects.\n';
let count = 0;
for (const family of FAMILIES) {
	const set = read(`@iconify-json/${family.pack}/icons.json`);
	const { author, license } = read(`@iconify-json/${family.pack}/info.json`);
	for (const out of OUT) mkdirSync(new URL(`${family.id}/`, out), { recursive: true });
	const groups = [];
	const names = new Set();
	/** Each icon's name in the package. */
	const fromOf = new Map();
	for (const icon of family.icons(set)) {
		const from = icon.from ?? icon.name;
		if (!/^[a-z0-9-]{1,100}$/.test(icon.name)) throw new Error(`${family.id}: "${icon.name}" can't be kept in a folder record`);
		if (names.has(icon.name)) throw new Error(`${family.id}: "${icon.name}" is there twice`);
		// Drawn as an image, an icon can't follow the text colour, so one that expects to would turn black.
		if (set.icons[from].body.includes('currentColor')) throw new Error(`${family.id}: "${icon.name}" uses the text colour`);
		names.add(icon.name);
		fromOf.set(icon.name, from);
		for (const out of OUT) writeFileSync(new URL(`${family.id}/${icon.name}.svg`, out), svg(set, from));
		let group = groups.find((g) => g.title === icon.group);
		if (!group) groups.push((group = { title: icon.group, icons: [] }));
		group.icons.push([icon.name, icon.label, icon.keywords]);
	}
	const picks = PICKS[family.id].split(' ');
	for (const pick of picks) if (!names.has(pick)) throw new Error(`${family.id}: "${pick}" is picked but isn't there`);
	count += names.size;
	const image = await sheet(groups.flatMap((g) => g.icons.map(([name]) => svg(set, fromOf.get(name)))));
	// Named by what's in it, since the service worker keeps a picture for good once it's been shown.
	const file = `sheets/${family.id}-${createHash('sha256').update(image).digest('hex').slice(0, 8)}.webp`;
	for (const out of OUT) writeFileSync(new URL(file, out), image);
	index.push({ id: family.id, title: family.title, source: family.source, by: author.name, url: author.url, license: license.title, sheet: { file, columns: COLUMNS }, picks, groups });
	credits += `\n${family.source} (${family.id}/)\n  By ${author.name}: ${author.url}\n  License: ${license.title}${license.url ? `, ${license.url}` : ''}\n`;
	console.log(`${family.title.padEnd(8)} ${String(names.size).padStart(5)}  ${family.source}`);
}
for (const out of OUT) {
	writeFileSync(new URL('index.json', out), JSON.stringify(index));
	writeFileSync(new URL('CREDITS.txt', out), credits);
}
console.log(`${count} folder icons written`);
