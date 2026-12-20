import { describe, expect, it } from 'vitest';
import { absoluteImage, bestIcon, findPageIcon, findPageImage, findPageTitle } from '#lib/core/page-image.ts';

const PAGE = 'https://example.test/articles/one';

describe('findPageImage', () => {
	it('reads og:image in either attribute order and quote style', () => {
		expect(findPageImage('<meta property="og:image" content="https://cdn.test/a.jpg">', PAGE)).toBe('https://cdn.test/a.jpg');
		expect(findPageImage("<META content='https://cdn.test/b.jpg' property='og:image' />", PAGE)).toBe('https://cdn.test/b.jpg');
		expect(findPageImage('<meta name=og:image content=https://cdn.test/c.jpg>', PAGE)).toBe('https://cdn.test/c.jpg');
	});

	it('prefers og:image over twitter:image and image_src, whatever the order', () => {
		const html = '<link rel="image_src" href="/l.png"><meta name="twitter:image" content="/t.png"><meta property="og:image" content="/o.png">';
		expect(findPageImage(html, PAGE)).toBe('https://example.test/o.png');
		expect(findPageImage('<link rel="image_src" href="/l.png"><meta name="twitter:image" content="/t.png">', PAGE)).toBe('https://example.test/t.png');
		expect(findPageImage('<link rel="image_src" href="l.png">', PAGE)).toBe('https://example.test/articles/l.png');
	});

	it('resolves relative and protocol-relative addresses and decodes entities', () => {
		expect(findPageImage('<meta property="og:image" content="//cdn.test/x.jpg?a=1&amp;b=2">', PAGE)).toBe('https://cdn.test/x.jpg?a=1&b=2');
	});

	it('skips what is not http or https, falling back to the next tag', () => {
		const html = '<meta property="og:image" content="data:image/png;base64,AAAA"><meta name="twitter:image" content="https://cdn.test/t.jpg">';
		expect(findPageImage(html, PAGE)).toBe('https://cdn.test/t.jpg');
		expect(findPageImage('<meta property="og:image" content="javascript:alert(1)">', PAGE)).toBe('');
	});

	it('gives nothing for a page without one', () => {
		expect(findPageImage('<html><head><title>x</title><meta property="og:title" content="x"></head></html>', PAGE)).toBe('');
		expect(findPageImage('<meta property="og:image" content="">', PAGE)).toBe('');
	});
});

describe('absoluteImage', () => {
	it('keeps http and https only', () => {
		expect(absoluteImage(' /a.png ', PAGE)).toBe('https://example.test/a.png');
		expect(absoluteImage('ftp://x.test/a.png', PAGE)).toBe('');
		expect(absoluteImage('http://[bad', PAGE)).toBe('');
	});
});

describe('findPageTitle', () => {
	it('reads the title, decoded and with whitespace collapsed', () => {
		expect(findPageTitle('<head><title>\n  Ben &amp; Jerry&#39;s   menu </title></head>')).toBe("Ben & Jerry's menu");
	});

	it('falls back to og:title, and gives nothing without either', () => {
		expect(findPageTitle('<title> </title><meta property="og:title" content="From OG">')).toBe('From OG');
		expect(findPageTitle('<head><meta charset="utf-8"></head>')).toBe('');
	});
});

describe('findPageIcon', () => {
	const page = 'https://a.test/post/1';
	it('takes the largest icon, resolved against the page', () => {
		const html = `<head>
			<link rel="icon" href="/16.png" sizes="16x16">
			<link rel="icon" href="/32.png" sizes="32x32">
			<link rel="stylesheet" href="/site.css">
		</head>`;
		expect(findPageIcon(html, page)).toBe('https://a.test/32.png');
	});
	it('prefers an apple-touch-icon over a small or unsized favicon', () => {
		const html = `<link rel="shortcut icon" href="/favicon.ico"><link rel="apple-touch-icon" href="touch.png">`;
		expect(findPageIcon(html, page)).toBe('https://a.test/post/touch.png');
	});
	it('takes a vector icon over any size', () => {
		const html = `<link rel="apple-touch-icon" href="/t.png" sizes="180x180"><link rel="icon" href="/i.svg" sizes="any">`;
		expect(findPageIcon(html, page)).toBe('https://a.test/i.svg');
	});
	it('takes an unsized .svg icon over an unsized .png one', () => {
		const html = `<link rel="alternate icon" href="/favicon.png"><link rel="icon" href="/favicon.svg?v=2">`;
		expect(findPageIcon(html, page)).toBe('https://a.test/favicon.svg?v=2');
	});
	it('ignores mask icons and falls back to the site’s /favicon.ico', () => {
		expect(findPageIcon('<link rel="mask-icon" href="/m.svg">', page)).toBe('https://a.test/favicon.ico');
	});
	it('skips icons that are not on the web', () => {
		expect(findPageIcon('<link rel="icon" href="data:image/png;base64,AAAA">', page)).toBe('https://a.test/favicon.ico');
	});
});

describe('bestIcon', () => {
	it('gives nothing for a page that is not on the web', () => {
		expect(bestIcon([], 'chrome://newtab/')).toBe('');
	});
});
