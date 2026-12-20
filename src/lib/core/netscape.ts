/**
 * The Netscape bookmark file format that every browser exports and imports: nested <DL> lists of <DT><H3> folders
 * and <DT><A> bookmarks, each bookmark optionally followed by a <DD> description. Browsers write it loosely (unclosed
 * <DT> and <p> tags), so it is read as a stream of the few tags that matter rather than as a document.
 */

export interface ParsedBookmark {
	kind: 'bookmark';
	url: string;
	title: string;
	description: string;
	/** When it was added, in seconds since 1970, when the file says. */
	addDate: number | null;
	/** Its tags' names, from a TAGS attribute (Firefox writes one; Chrome and Edge don't). */
	tags: string[];
}

export interface ParsedFolder {
	kind: 'folder';
	name: string;
	children: (ParsedFolder | ParsedBookmark)[];
}

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0' };

export function decodeEntities(text: string): string {
	return text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
		if (e[0] === '#') {
			const code = e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
			return Number.isFinite(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : m;
		}
		return ENTITIES[e.toLowerCase()] ?? m;
	});
}

export function escapeHtml(text: string): string {
	return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function attribute(attrs: string, name: string): string | null {
	const m = new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i').exec(attrs);
	return m ? decodeEntities(m[2] ?? m[3] ?? m[4] ?? '') : null;
}

const clean = (text: string) => decodeEntities(text.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim();

/** A description's text: line breaks (<BR>) kept, other tags dropped. */
const cleanLines = (text: string) =>
	decodeEntities(text.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]*>/g, ''))
		.split('\n')
		.map((l) => l.replace(/\s+/g, ' ').trim())
		.join('\n')
		.trim();

/** The text from `from` up to the closing tag `close`, or to the end. */
function textUntil(html: string, from: number, close: RegExp): string {
	const rest = html.slice(from);
	const end = rest.search(close);
	return end < 0 ? rest : rest.slice(0, end);
}

/** Reads a bookmark file into a tree under one root folder (named by the file's <H1>, or "Bookmarks"). */
export function parseNetscape(html: string): ParsedFolder {
	const root: ParsedFolder = { kind: 'folder', name: 'Bookmarks', children: [] };
	const h1 = /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(html);
	if (h1) root.name = clean(h1[1] ?? '') || root.name;

	const stack: ParsedFolder[] = [];
	let pending: ParsedFolder | null = null;
	let last: ParsedBookmark | null = null;
	const tag = /<(\/?)(dl|h3|a|dd)\b([^>]*)>/gi;
	let m: RegExpExecArray | null;
	const current = () => stack[stack.length - 1] ?? root;

	while ((m = tag.exec(html))) {
		const [, close, rawName = '', attrs = ''] = m;
		const name = rawName.toLowerCase();
		if (name === 'dl') {
			if (close) {
				stack.pop();
			} else if (pending) {
				stack.push(pending);
				pending = null;
			} else if (stack.length === 0) {
				// The outermost list: its items belong to the root.
				stack.push(root);
			} else {
				// A list with no folder heading: its items stay in the folder around it.
				stack.push(current());
			}
			last = null;
		} else if (name === 'h3' && !close) {
			const folder: ParsedFolder = { kind: 'folder', name: clean(textUntil(html, tag.lastIndex, /<\/h3>/i)) || 'Untitled folder', children: [] };
			current().children.push(folder);
			pending = folder;
			last = null;
		} else if (name === 'a' && !close) {
			const title = clean(textUntil(html, tag.lastIndex, /<\/a>/i));
			const date = Number(attribute(attrs, 'add_date'));
			const tags = (attribute(attrs, 'tags') ?? '')
				.split(',')
				.map((t) => t.replace(/\s+/g, ' ').trim())
				.filter(Boolean);
			last = { kind: 'bookmark', url: (attribute(attrs, 'href') ?? '').trim(), title, description: '', addDate: Number.isFinite(date) && date > 0 ? date : null, tags };
			current().children.push(last);
		} else if (name === 'dd' && !close) {
			if (last) {
				last.description = cleanLines(textUntil(html, tag.lastIndex, /<(dt|dl|\/dl|dd)\b/i));
				last = null;
			}
		}
	}
	return root;
}

export interface ExportNode {
	name: string;
	folders: ExportNode[];
	bookmarks: { url: string; title: string; description: string; added: string; tags: string[] }[];
}

/** Writes a tree as a bookmark file that browsers import. */
export function writeNetscape(root: ExportNode): string {
	const out = [
		'<!DOCTYPE NETSCAPE-Bookmark-file-1>',
		'<!-- This is an automatically generated file. It will be read and overwritten. DO NOT EDIT! -->',
		'<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
		`<TITLE>${escapeHtml(root.name)}</TITLE>`,
		`<H1>${escapeHtml(root.name)}</H1>`
	];
	const seconds = (iso: string) => Math.floor(Date.parse(iso) / 1000);
	const list = (node: ExportNode, depth: number) => {
		const pad = '    '.repeat(depth);
		out.push(`${pad}<DL><p>`);
		for (const f of node.folders) {
			out.push(`${pad}    <DT><H3>${escapeHtml(f.name)}</H3>`);
			list(f, depth + 1);
		}
		for (const b of node.bookmarks) {
			const tags = b.tags.length ? ` TAGS="${escapeHtml(b.tags.join(','))}"` : '';
			out.push(`${pad}    <DT><A HREF="${escapeHtml(b.url)}" ADD_DATE="${seconds(b.added)}"${tags}>${escapeHtml(b.title)}</A>`);
			if (b.description) out.push(`${pad}    <DD>${escapeHtml(b.description).replace(/\n/g, '<BR>')}`);
		}
		out.push(`${pad}</DL><p>`);
	};
	list(root, 0);
	return `${out.join('\n')}\n`;
}
