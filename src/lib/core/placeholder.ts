import { newTagId } from '#lib/core/tags.ts';
import { EXPORT_APP, type ExportFile } from '#lib/core/transfer.ts';
import { FORMAT, startOrder, UNSORTED_ID, type BookmarkRecord, type FolderIcon, type FolderRecord, type Sort, type TagMark, type TagRecord } from '#lib/core/types.ts';
import { checkBookmark, checkFolder, checkTag } from '#lib/core/validate.ts';

/**
 * A made-up library for browser tests, as a bookmarks.json to import: nested folders with icons, bookmarks of many
 * shapes, tags and a filled Trash. The same `count` always gives the same records, with times counted back from `now`,
 * so "2 days ago" and the days left in Trash stay true whenever it's made. Every record goes through the same checks
 * as a stored one.
 */

export const DEFAULT_COUNT = 400;

const HOUR = 3_600_000;
const DAY = 24 * HOUR;

/** What a top-level folder's bookmarks are about: the sites they're on, what their titles name, and their tags. */
interface Area {
	hosts: string[];
	subjects: string[];
	tags: string[];
}

interface FolderSpec {
	name: string;
	icon?: FolderIcon;
	sort?: Sort;
	/** How many shares of the bookmarks it gets; 1 when left out, 0 for an empty folder. */
	share?: number;
	/** Days since it was moved to Trash. */
	trashedDays?: number;
	inside?: FolderSpec[];
}

const color = (name: string): FolderIcon => ({ kind: 'color', color: name });
const picture = (family: string, name: string): FolderIcon => ({ kind: 'picture', family, name });

const TREE: (FolderSpec & { area: Area })[] = [
	{
		name: 'Development',
		icon: picture('emoji', 'laptop'),
		area: {
			hosts: ['github.com', 'developer.mozilla.org', 'svelte.dev', 'web.dev', 'stackoverflow.com', 'css-tricks.com', 'www.typescriptlang.org'],
			subjects: ['container queries', 'service workers', 'view transitions', 'TypeScript generics', 'Svelte runes', 'IndexedDB', 'CSS grid', 'Web Locks', 'bundle size', 'focus management', 'HTTP caching', 'pointer events'],
			tags: ['reference', 'javascript', 'css', 'typescript', 'svelte', 'performance', 'open source', 'tools', 'accessibility', 'tutorial']
		},
		inside: [
			{
				name: 'Frontend',
				icon: color('blue'),
				share: 2,
				inside: [
					{ name: 'CSS', icon: picture('tech', 'css'), sort: 'name-asc', share: 2 },
					{ name: 'JavaScript', icon: picture('tech', 'javascript') },
					{
						name: 'Frameworks',
						inside: [
							{ name: 'Svelte', icon: picture('tech', 'svelte'), inside: [{ name: 'Components', inside: [{ name: 'Drag and drop', inside: [{ name: 'Touch support' }] }] }] },
							{ name: 'React', icon: picture('tech', 'react') }
						]
					}
				]
			},
			{ name: 'Backend', icon: color('forest'), inside: [{ name: 'Databases', icon: picture('tech', 'postgresql') }, { name: 'Docker', icon: picture('tech', 'docker') }] },
			{ name: 'Tools', icon: picture('emoji', 'hammer-and-wrench'), sort: 'manual' }
		]
	},
	{
		name: 'Design',
		icon: picture('emoji', 'artist-palette'),
		area: {
			hosts: ['www.figma.com', 'dribbble.com', 'fonts.google.com', 'www.awwwards.com', 'www.smashingmagazine.com', 'lucide.dev'],
			subjects: ['type scales', 'color contrast', 'icon sets', 'empty states', 'dark themes', 'motion curves', 'serif pairings', 'touch targets', 'dashboard layouts'],
			tags: ['design', 'inspiration', 'typography', 'color', 'icons', 'accessibility', 'free']
		},
		inside: [{ name: 'Typography', icon: color('plum') }, { name: 'Inspiration', icon: picture('emoji', 'light-bulb'), share: 2 }, { name: 'Icons' }]
	},
	{
		name: 'Recipes',
		icon: picture('emoji', 'cooking'),
		sort: 'name-asc',
		area: {
			hosts: ['www.seriouseats.com', 'cooking.nytimes.com', 'www.bbcgoodfood.com', 'www.kingarthurbaking.com', 'smittenkitchen.com'],
			subjects: ['smoked brisket', 'sourdough', 'chicken tikka', 'miso soup', 'apple crumble', 'fresh pasta', 'black bean chili', 'focaccia', 'roast potatoes', 'pad thai'],
			tags: ['dinner', 'baking', 'vegetarian', 'quick', 'weekend', 'to try', 'family']
		},
		inside: [
			{ name: 'Weeknight dinners', share: 2 },
			{ name: 'Baking', icon: color('brown'), inside: [{ name: 'Bread' }, { name: 'Cakes and cookies' }] },
			{ name: 'Grilling', icon: color('red') }
		]
	},
	{
		name: 'Travel',
		icon: picture('emoji', 'airplane'),
		area: {
			hosts: ['www.lonelyplanet.com', 'www.atlasobscura.com', 'www.nps.gov', 'www.seat61.com', 'en.wikivoyage.org'],
			subjects: ['Kyoto in autumn', 'the Dolomites', 'Lisbon on foot', 'night trains', 'Olympic National Park', 'Montréal food markets', 'coastal hikes', 'packing light'],
			tags: ['travel', 'trip 2027', 'hiking', 'food', 'to book', 'family']
		},
		inside: [
			{ name: 'Japan', icon: picture('flags', 'jp'), inside: [{ name: 'Kyoto' }, { name: 'Tokyo' }] },
			{ name: 'Italy', icon: picture('flags', 'it') },
			{ name: 'National parks', icon: picture('emoji', 'mountain') }
		]
	},
	{
		name: 'Reading',
		icon: picture('emoji', 'books'),
		area: {
			hosts: ['www.theatlantic.com', 'aeon.co', 'www.newyorker.com', 'en.wikipedia.org', 'news.ycombinator.com', 'arstechnica.com'],
			subjects: ['deep-sea cables', 'the history of maps', 'slow software', 'urban trees', 'the night sky', 'handwriting', 'public libraries', 'shipping containers'],
			tags: ['read later', 'long read', 'science', 'history', 'favorite']
		},
		inside: [{ name: 'Articles', sort: 'date-asc', share: 9 }, { name: 'Books to read', icon: color('indigo') }, { name: 'Newsletters', sort: 'name-desc' }]
	},
	{
		name: 'Home',
		icon: picture('emoji', 'house'),
		area: {
			hosts: ['www.home-assistant.io', 'www.ifixit.com', 'www.familyhandyman.com', 'www.ikea.com', 'www.nytimes.com'],
			subjects: ['door sensors', 'a leaking tap', 'raised beds', 'dimmable lamps', 'insulation', 'a squeaky floor', 'paint colors', 'dishwasher parts'],
			tags: ['diy', 'smart home', 'garden', 'repair', 'to buy', 'manual']
		},
		inside: [{ name: 'Garden', icon: color('green') }, { name: 'Repairs' }, { name: 'Manuals and warranties for everything in the house, including the ones nobody ever reads' }]
	},
	{
		name: 'Money',
		icon: color('gold'),
		area: {
			hosts: ['www.investopedia.com', 'www.nerdwallet.com', 'www.bogleheads.org', 'www.consumerreports.org'],
			subjects: ['index funds', 'a household budget', 'credit card points', 'home insurance', 'tax deadlines'],
			tags: ['finance', 'reference', 'yearly', 'tools']
		}
	},
	{
		name: 'Music and film',
		icon: picture('emoji', 'guitar'),
		area: {
			hosts: ['www.youtube.com', 'bandcamp.com', 'letterboxd.com', 'pitchfork.com', 'vimeo.com'],
			subjects: ['live sessions', 'ambient records', 'guitar pedals', 'film scores', 'short documentaries', 'record shops'],
			tags: ['video', 'music', 'watch later', 'favorite', 'gift ideas']
		},
		inside: [{ name: 'Concerts' }, { name: 'Watch later', icon: color('magenta') }]
	},
	{
		name: 'Someday',
		share: 0,
		area: { hosts: [], subjects: [], tags: [] }
	},
	{
		name: 'Old job',
		icon: picture('emoji', 'briefcase'),
		trashedDays: 12,
		area: {
			hosts: ['www.atlassian.com', 'www.notion.com', 'slack.com'],
			subjects: ['sprint planning', 'meeting notes', 'release checklists'],
			tags: ['work', 'reference']
		},
		inside: [{ name: 'Clients' }]
	}
];

/** Tags with no bookmarks, or with names that test the layout. */
const EXTRA_TAGS = ['unused', 'a tag with quite a long name that has to be cut or wrapped somewhere', '日本語', '🎉 party'];

const TITLES = [
	(s: string) => `A practical guide to ${s}`,
	(s: string) => `What I learned about ${s}`,
	(s: string) => `${s[0]!.toUpperCase()}${s.slice(1)}, explained`,
	(s: string) => `The best of ${s}`,
	(s: string) => `Everything you need to know about ${s} before you start`,
	(s: string) => `Notes on ${s}`,
	(s: string) => `${s[0]!.toUpperCase()}${s.slice(1)}: a beginner's walkthrough with examples, common mistakes and further reading`
];

const NOTES = [
	'Come back to this one.',
	'The second half is the useful part.',
	'Recommended by a friend.\n\nCompare with the other one in this folder before deciding.',
	'Check whether there is a newer version. The comments under the page have a few corrections, and one of them links to a much better example than the one in the text.'
];

type Odd = Partial<Pick<BookmarkRecord, 'url' | 'pageTitle' | 'title' | 'notes' | 'image' | 'icon'>>;

/** Bookmarks that test the layout. They're the first ones made, in Unsorted. */
const ODD: Odd[] = [
	{ pageTitle: 'A page whose title goes on for far longer than any list row could reasonably show, because whoever wrote it put the whole first paragraph of the article into the title and then added the name of the site, the section and the author at the end | Example Magazine' },
	{ pageTitle: 'Donaudampfschifffahrtselektrizitätenhauptbetriebswerkbauunterbeamtengesellschaft_without_a_single_space_to_break_at' },
	{ pageTitle: '', url: 'https://example.com/no-title' },
	{ pageTitle: 'A very long address', url: `https://example.com/search?${Array.from({ length: 24 }, (_, i) => `filter${i}=value-${i}`).join('&')}` },
	{ pageTitle: '京都の紅葉ガイド:おすすめの寺院と散歩道' },
	{ pageTitle: 'دليل المبتدئين إلى الخط العربي' },
	{ pageTitle: '🎸 Emoji first, <b>markup</b> & "quotes" after' },
	{ pageTitle: 'The page’s own title', title: 'A title of my own' },
	{ pageTitle: 'Long notes', notes: Array.from({ length: 12 }, (_, i) => `${i + 1}. ${NOTES[3]}`).join('\n\n') },
	{ pageTitle: 'Images that fail to load', image: 'https://image.invalid/preview.png', icon: 'https://image.invalid/icon.png' },
	{ pageTitle: 'A local address with a port', url: 'http://localhost:3000/admin' },
	{ pageTitle: 'Every tag there is' }
];

/** Preview images are mostly wide, as real ones are, with some square and tall ones. */
const pickHeight = (n: number) => [168, 180, 213, 180, 320, 168, 480, 180, 900][n % 9]!;

/** Numbers from 0 up to 1, the same ones each time (mulberry32). */
function repeatable(seed: number): () => number {
	return () => {
		seed = (seed + 0x6d2b79f5) | 0;
		let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

const slug = (s: string) =>
	s
		.normalize('NFD')
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

/** The made-up library, with `count` bookmarks (never fewer than the ones that test the layout). */
export function placeholderExport(now: string, count = DEFAULT_COUNT): ExportFile {
	const random = repeatable(1);
	const pick = <T>(list: readonly T[]): T => list[Math.floor(random() * list.length)]!;
	const ago = (ms: number) => new Date(Date.parse(now) - Math.round(ms)).toISOString();
	const made = ago(900 * DAY);

	const tags = new Map<string, TagRecord>();
	const addTag = (name: string) => {
		if (tags.has(name)) return;
		const id = newTagId(name, () => false);
		tags.set(name, checkTag({ format: FORMAT, id, name, updated: made, deleted: null } satisfies TagRecord));
	};
	for (const name of [...TREE.flatMap((t) => t.area.tags), ...EXTRA_TAGS]) addTag(name);

	const folders: FolderRecord[] = [];
	/** Each folder once for every share it has, to pick from. */
	const homes: { folderId: string; area: Area }[] = [];
	const addFolder = (spec: FolderSpec, area: Area, parentId: string | null, order: number) => {
		const trashed = spec.trashedDays === undefined ? null : ago(spec.trashedDays * DAY);
		const f = checkFolder({
			format: FORMAT,
			id: `placeholder-f${folders.length + 1}`,
			name: spec.name,
			parentId,
			order,
			sort: spec.sort ?? 'date-desc',
			icon: spec.icon ?? null,
			updated: trashed ?? made,
			trashed,
			deleted: null
		} satisfies FolderRecord);
		folders.push(f);
		for (let i = 0; i < (spec.share ?? 1); i++) homes.push({ folderId: f.id, area });
		spec.inside?.forEach((child, i) => addFolder(child, area, f.id, i));
	};
	// Unsorted, which every library makes for itself, is first.
	TREE.forEach((spec, i) => addFolder(spec, spec.area, null, i + 1));

	const bookmarks: BookmarkRecord[] = [];
	const addBookmark = (fields: Pick<BookmarkRecord, 'url' | 'pageTitle' | 'folderId'> & Partial<BookmarkRecord>, tagNames: readonly string[], created: string) => {
		const marks: Record<string, TagMark> = Object.fromEntries(tagNames.map((name) => [tags.get(name)!.id, { on: true, at: created }]));
		bookmarks.push(
			checkBookmark({
				format: FORMAT,
				id: `placeholder-b${bookmarks.length + 1}`,
				title: '',
				notes: '',
				tags: marks,
				order: startOrder(created),
				image: '',
				icon: '',
				created,
				updated: fields.trashed ?? created,
				trashed: null,
				deleted: null,
				...fields
			} satisfies BookmarkRecord)
		);
	};

	ODD.forEach((odd, i) => {
		const everyTag = i === ODD.length - 1;
		addBookmark({ url: `https://example.com/odd/${i + 1}`, pageTitle: '', folderId: UNSORTED_ID, ...odd }, everyTag ? [...tags.keys()].filter((t) => t !== 'unused') : [], ago((i + 1) * HOUR));
	});

	while (bookmarks.length < count) {
		const n = bookmarks.length + 1;
		const { folderId, area } = pick(homes);
		const subject = pick(area.subjects);
		const host = pick(area.hosts);
		// Cubed, so most are recent and a few are years old.
		const age = random() ** 3 * 800 * DAY + HOUR;
		const tagNames = area.tags.filter(() => random() < 0.22);
		const look = random();
		const trashed = random() < 0.03 ? ago(Math.min(age, random() * 27 * DAY)) : null;
		addBookmark(
			{
				url: `https://${host}/${slug(subject)}-${n}`,
				pageTitle: pick(TITLES)(subject),
				title: random() < 0.1 ? `My pick: ${subject}` : '',
				notes: random() < 0.2 ? pick(NOTES) : '',
				folderId: random() < 0.05 ? UNSORTED_ID : folderId,
				image: look < 0.35 ? `https://picsum.photos/seed/placeholder-${n % 40}/320/${pickHeight(n)}` : '',
				icon: look < 0.8 ? `https://${host}/favicon.ico` : '',
				trashed
			},
			tagNames,
			ago(age)
		);
	}

	return { app: EXPORT_APP, format: FORMAT, exported: now, folders, bookmarks, tags: [...tags.values()], settings: [] };
}
