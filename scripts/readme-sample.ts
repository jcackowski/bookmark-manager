/**
 * Writes .playwright-cli/readme-sample.json: a small library of real pages for the README's screenshots, which
 * scripts/readme-screenshots.js takes. Run it first: node scripts/readme-sample.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { placeholderExport } from '../src/lib/core/placeholder.ts';
import type { FolderIcon, FolderRecord, BookmarkRecord, TagRecord } from '../src/lib/core/types.ts';

const base = placeholderExport(new Date().toISOString());
const now = Date.now(), DAY = 864e5, iso = (d: number) => new Date(now - d * DAY).toISOString(), old = iso(400);
const pic = (name: string, family = 'emoji'): FolderIcon => ({ kind: 'picture', family, name }), col = (color: string): FolderIcon => ({ kind: 'color', color });
const folders: FolderRecord[] = [], tags: Record<string, TagRecord> = {}, bookmarks: BookmarkRecord[] = [];
const folder = (id: string, name: string, icon: FolderIcon, parentId: string | null = null) => folders.push({ ...base.folders[0]!, id, name, parentId, order: folders.length + 1, sort: 'date-desc', icon, updated: old });
folder('dev', 'Development', pic('laptop')); folder('css', 'CSS', col('blue'), 'dev');
folder('design', 'Design', pic('artist-palette')); folder('type', 'Typography', col('plum'), 'design');
folder('recipes', 'Recipes', pic('cooking')); folder('baking', 'Baking', col('brown'), 'recipes');
folder('travel', 'Travel', pic('airplane')); folder('japan', 'Japan', pic('jp', 'flags'), 'travel');
folder('reading', 'Reading', pic('books')); folder('home', 'Home', pic('house'));
/** Each page's own preview image (its og:image), as the extension would find it. */
const images: Record<string, string> = {
	'https://every-layout.dev/': 'https://every-layout.dev/images/card.png',
	'https://github.com/microsoft/fluentui-emoji': 'https://repository-images.githubusercontent.com/390896426/4a084ff4-1c7d-41d8-82fa-135cf9d6584e',
	'https://lawsofux.com/': 'https://lawsofux.com/home/social.en.png',
	'https://lucide.dev/icons/': 'https://lucide.dev/og.png',
	'https://www.nasa.gov/image-of-the-day/': 'https://www.nasa.gov/wp-content/uploads/2019/08/589552main_as11-40-5875_full.jpg',
	'https://practicaltypography.com/': 'https://practicaltypography.com/images/og-image.jpg',
	'https://svelte.dev/docs/svelte/overview': 'https://svelte.dev/docs/svelte/overview/card.png',
	'https://web.dev/learn/css': 'https://web.dev/learn/css/card.png',
	'https://www.kingarthurbaking.com/recipes/no-knead-sourdough-bread-recipe': 'https://www.kingarthurbaking.com/sites/default/files/2026-04/2025_No-Knead-Sourdough-Bread_BOTW_Lifestyle_ALT_H_070_0.jpg',
	'https://www.nps.gov/olym/index.htm': 'https://www.nps.gov/common/uploads/banner_image/pwr/homepage/24B35902-92B6-77CA-0C35FCF526C94819.jpg',
	'https://openlibrary.org/': 'https://openlibrary.org/static/images/ol-banner.png'
};
const tag = (n: string) => (tags[n] ??= { ...base.tags[0]!, id: 't-sample' + Object.keys(tags).length, name: n, updated: old }).id;
const add = (folderId: string, days: number, url: string, pageTitle: string, icon: string, names: string[] = [], title = '', notes = '') => bookmarks.push({ ...base.bookmarks[20]!, id: 'sample-b' + bookmarks.length, url, pageTitle, title, notes, folderId, icon: icon ? new URL(icon, url).href : '', image: images[url] ?? '', tags: Object.fromEntries(names.map((n) => [tag(n), { on: true, at: iso(days) }])), order: -(now - days * DAY), created: iso(days), updated: iso(days) });
add('design', 1, 'https://every-layout.dev/', 'Relearn CSS layout: Every Layout', '/images/favicon.png', ['css', 'reference'], '', 'The Switcher and the Sidebar cover most of what I need.');
add('design', 3, 'https://github.com/microsoft/fluentui-emoji', 'microsoft/fluentui-emoji: A collection of familiar, friendly, and modern emoji from Microsoft', 'https://github.githubassets.com/favicons/favicon.png', ['icons', 'free'], 'Fluent Emoji');
add('design', 6, 'https://lawsofux.com/', 'Home | Laws of UX', '', ['reference'], 'Laws of UX');
add('design', 11, 'https://lucide.dev/icons/', 'Icons – Lucide', '', ['icons', 'free']);
add('design', 19, 'https://www.nasa.gov/image-of-the-day/', 'Image of the Day - NASA', 'https://www.nasa.gov/wp-content/plugins/nasa-hds-core-setup/assets/favicons/apple-touch-icon-72x72.png', ['inspiration'], '', 'For colour palettes.');
add('type', 8, 'https://fonts.google.com/specimen/Literata', 'Literata - Google Fonts', 'https://www.gstatic.com/images/branding/product/1x/google_fonts_64dp.png', ['free']);
add('type', 30, 'https://practicaltypography.com/', 'Butterick’s Practical Typography', '', ['reference']);
add('dev', 2, 'https://svelte.dev/docs/svelte/overview', 'Overview • Svelte Docs', '/favicon.png', ['reference']);
add('dev', 9, 'https://www.typescriptlang.org/docs/handbook/2/generics.html', 'TypeScript: Documentation - Generics', '/icons/icon-72x72.png', ['reference']);
add('css', 4, 'https://developer.mozilla.org/en-US/docs/Web/CSS/Guides/Grid_layout', 'CSS grid layout - CSS | MDN', '/apple-touch-icon.png', ['css', 'reference']);
add('css', 14, 'https://web.dev/learn/css', 'Learn CSS | web.dev', '', ['css']);
add('baking', 5, 'https://www.kingarthurbaking.com/recipes/no-knead-sourdough-bread-recipe', 'No-Knead Sourdough Bread Recipe | King Arthur Baking', '', ['weekend']);
add('travel', 7, 'https://www.nps.gov/olym/index.htm', 'Olympic National Park (U.S. National Park Service)', '', ['trip ideas']);
add('japan', 10, 'https://www.atlasobscura.com/places/fushimi-inari-shrine', 'Fushimi Inari-taisha Shrine in Kyoto - Atlas Obscura', '', ['trip ideas']);
add('reading', 12, 'https://www.gutenberg.org/', 'Free eBooks | Project Gutenberg', '/gutenberg/favicon.ico', ['free']);
add('reading', 15, 'https://openlibrary.org/', 'Welcome to Open Library | Open Library', '/static/images/openlibrary-128x128.png', ['free']);
add('home', 21, 'https://www.ifixit.com/Guide', 'Repair Manuals for Every Thing - iFixit', 'https://assets.cdn.ifixit.com/static/icons/ifixit/apple-touch-icon-72x72.png', ['reference']);
mkdirSync('.playwright-cli', { recursive: true });
writeFileSync('.playwright-cli/readme-sample.json', JSON.stringify({ ...base, folders, bookmarks, tags: Object.values(tags) }));
