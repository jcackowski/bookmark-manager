import { describe, expect, it } from 'vitest';
import { sharedPage } from '#lib/core/shared-page.ts';

describe('sharedPage', () => {
	it('takes the url field when it holds an address', () => {
		expect(sharedPage({ url: 'https://a.test/x', title: 'A page' })).toEqual({ url: 'https://a.test/x', title: 'A page' });
	});

	it('finds the link in text, as Android sends it, with the words around it as the title', () => {
		expect(sharedPage({ text: 'Bread recipe https://a.test/bread' })).toEqual({ url: 'https://a.test/bread', title: 'Bread recipe' });
		expect(sharedPage({ text: 'https://a.test/bread', title: 'Bread' })).toEqual({ url: 'https://a.test/bread', title: 'Bread' });
		expect(sharedPage({ text: 'Look at this: https://a.test/x.' })).toEqual({ url: 'https://a.test/x', title: 'Look at this' });
	});

	it('looks in the title last, and never uses an address as the title', () => {
		expect(sharedPage({ title: 'https://a.test/' })).toEqual({ url: 'https://a.test/', title: '' });
		expect(sharedPage({ url: '', text: '', title: 'See (https://a.test/p)' })).toEqual({ url: 'https://a.test/p', title: '' });
	});

	it('keeps query strings and fragments', () => {
		expect(sharedPage({ text: 'https://a.test/watch?v=1&t=2#c' })?.url).toBe('https://a.test/watch?v=1&t=2#c');
	});

	it('is null when nothing shared is a web address', () => {
		expect(sharedPage({ text: 'just some words', title: 'mailto:x@y.test' })).toBeNull();
		expect(sharedPage({})).toBeNull();
	});
});
