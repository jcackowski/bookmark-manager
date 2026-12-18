import { describe, expect, it } from 'vitest';
import { clippedUrl, shownHost, shownTitle, shownUrl } from '#lib/core/types.ts';

describe('shown text', () => {
	it('prefers your title, then the page title, then the address', () => {
		expect(shownTitle({ title: 'Mine', pageTitle: 'Page', url: 'https://a.test' })).toBe('Mine');
		expect(shownTitle({ title: ' ', pageTitle: 'Page', url: 'https://a.test' })).toBe('Page');
		expect(shownTitle({ title: '', pageTitle: '', url: 'https://a.test' })).toBe('https://a.test');
	});

	it('shortens an address for display', () => {
		expect(shownUrl('https://www.example.com/')).toBe('example.com');
		expect(shownUrl('http://example.com/a/b?c=1')).toBe('example.com/a/b?c=1');
	});

	it('shows a page by its host, keeping subdomains but not "www."', () => {
		expect(shownHost('https://www.example.com/a?b=1')).toBe('example.com');
		expect(shownHost('https://docs.github.com/en/actions')).toBe('docs.github.com');
		expect(shownHost('not an address')).toBe('not an address');
	});

	it('cuts a long address to a hint', () => {
		expect(clippedUrl('https://a.test/short')).toBe('a.test/short');
		const long = clippedUrl(`https://a.test/${'x'.repeat(200)}`, 20);
		expect(long).toHaveLength(20);
		expect(long.endsWith('…')).toBe(true);
	});
});
