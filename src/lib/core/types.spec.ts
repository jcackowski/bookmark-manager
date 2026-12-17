import { describe, expect, it } from 'vitest';
import { shownTitle, shownUrl } from '#lib/core/types.ts';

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
});
