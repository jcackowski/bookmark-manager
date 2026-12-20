import { describe, expect, it } from 'vitest';
import { decodeEntities, parseNetscape, writeNetscape, type ParsedBookmark, type ParsedFolder } from '#lib/core/netscape.ts';

/** The shape Chrome and Edge export: unclosed <DT> and <p>, the bookmarks bar as a flagged folder. */
const CHROME = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<!-- This is an automatically generated file.
     It will be read and overwritten.
     DO NOT EDIT! -->
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks</H1>
<DL><p>
    <DT><H3 ADD_DATE="1700000000" LAST_MODIFIED="1700000001" PERSONAL_TOOLBAR_FOLDER="true">Bookmarks bar</H3>
    <DL><p>
        <DT><A HREF="https://www.seriouseats.com/brisket" ADD_DATE="1700000100" ICON="data:image/png;base64,AAA">Brisket &amp; ribs</A>
        <DT><H3 ADD_DATE="1700000200">Taxes</H3>
        <DL><p>
            <DT><A HREF="https://www.irs.gov/estimated" ADD_DATE="1700000300">Estimated taxes</A>
        </DL><p>
    </DL><p>
    <DT><A HREF="chrome://settings/" ADD_DATE="1700000400">Settings</A>
    <DT><A HREF="https://example.com/" ADD_DATE="1700000500">Example</A>
</DL><p>
`;

/** Firefox's shape: descriptions in <DD>, smart bookmarks with place: addresses. */
const FIREFOX = `<!DOCTYPE NETSCAPE-Bookmark-file-1>
<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'none'; img-src data: *; object-src 'none'"></meta>
<TITLE>Bookmarks</TITLE>
<H1>Bookmarks Menu</H1>
<DL><p>
    <DT><A HREF="place:sort=8&maxResults=10" ADD_DATE="1700000000">Recent Tags</A>
    <DT><A HREF="https://developer.mozilla.org/" ADD_DATE="1700000600" LAST_MODIFIED="1700000601">MDN</A>
<DD>Web docs &lt;the good ones&gt;<BR>second line
    <HR>    <DT><H3 ADD_DATE="1700000700" LAST_MODIFIED="1700000701" PERSONAL_TOOLBAR_FOLDER="true">Bookmarks Toolbar</H3>
<DD>Add bookmarks to this folder to see them displayed on the Bookmarks Toolbar
    <DL><p>
        <DT><A HREF="https://www.mozilla.org/" ADD_DATE="1700000800">Mozilla</A>
    </DL><p>
</DL>
`;

const names = (f: ParsedFolder): unknown[] => f.children.map((c) => (c.kind === 'folder' ? { [c.name]: names(c) } : c.title));

describe('parseNetscape', () => {
	it('reads a Chrome export: nested folders, titles, dates, entities', () => {
		const root = parseNetscape(CHROME);
		expect(root.name).toBe('Bookmarks');
		expect(names(root)).toEqual([{ 'Bookmarks bar': ['Brisket & ribs', { Taxes: ['Estimated taxes'] }] }, 'Settings', 'Example']);
		const brisket = (root.children[0] as ParsedFolder).children[0] as ParsedBookmark;
		expect(brisket).toEqual({ kind: 'bookmark', url: 'https://www.seriouseats.com/brisket', title: 'Brisket & ribs', description: '', addDate: 1700000100, tags: [] });
	});

	it('reads a Firefox export: descriptions with line breaks, and a folder description is not given to a bookmark', () => {
		const root = parseNetscape(FIREFOX);
		expect(root.name).toBe('Bookmarks Menu');
		expect(names(root)).toEqual(['Recent Tags', 'MDN', { 'Bookmarks Toolbar': ['Mozilla'] }]);
		expect((root.children[1] as ParsedBookmark).description).toBe('Web docs <the good ones>\nsecond line');
		const toolbar = root.children[2] as ParsedFolder;
		expect((toolbar.children[0] as ParsedBookmark).description).toBe('');
	});

	it('reads nothing from a file that is not a bookmark file', () => {
		expect(parseNetscape('<html><body>hello</body></html>').children).toEqual([]);
	});
});

describe('writeNetscape', () => {
	it('writes a file that reads back the same', () => {
		const html = writeNetscape({
			name: 'Bookmarks',
			folders: [{ name: 'Grills & "smokers"', folders: [], bookmarks: [{ url: 'https://a.test/?x=1&y=2', title: 'A <b>', description: 'one\ntwo', added: '2023-11-14T22:13:20.000Z', tags: ['bbq', 'Tips & "tricks"'] }] }],
			bookmarks: []
		});
		expect(html.startsWith('<!DOCTYPE NETSCAPE-Bookmark-file-1>')).toBe(true);
		const back = parseNetscape(html);
		const folder = back.children[0] as ParsedFolder;
		expect(folder.name).toBe('Grills & "smokers"');
		expect(folder.children[0]).toEqual({ kind: 'bookmark', url: 'https://a.test/?x=1&y=2', title: 'A <b>', description: 'one\ntwo', addDate: 1700000000, tags: ['bbq', 'Tips & "tricks"'] });
	});
});

describe('decodeEntities', () => {
	it('decodes named and numeric entities and leaves unknown ones', () => {
		expect(decodeEntities('&amp;&#39;&#x263A;&nope;')).toBe("&'☺&nope;");
	});
});
