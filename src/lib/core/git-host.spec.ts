import { describe, expect, it } from 'vitest';
import { fakeGitHost } from '#lib/core/fake-git-host.ts';
import { gitHost, repoAddress, repoName } from '#lib/core/git-host.ts';

describe('repoAddress', () => {
	it.each([
		['ann/bookmarks', 'https://github.com/ann/bookmarks'],
		[' github.com/ann/bookmarks ', 'https://github.com/ann/bookmarks'],
		['https://www.github.com/ann/bookmarks.git', 'https://github.com/ann/bookmarks'],
		['https://github.com/ann/bookmarks/tree/main?x=1#readme', 'https://github.com/ann/bookmarks']
	])('takes %j for GitHub', (typed, url) => expect(repoAddress('github', typed)).toBe(url));

	it.each([
		['git.test/ann/bookmarks/', 'https://git.test/ann/bookmarks'],
		['https://home.test:3000/gitea/ann/bookmarks.git', 'https://home.test:3000/gitea/ann/bookmarks']
	])('takes %j for Gitea', (typed, url) => expect(repoAddress('gitea', typed)).toBe(url));

	it.each([
		['github', '', 'Enter the address'],
		['github', 'bookmarks', "isn't a github.com address"],
		['github', 'https://github.com/ann', 'whole address'],
		['github', 'https://git.test/ann/bookmarks', 'choose Gitea or Forgejo'],
		['github', 'http://github.com/ann/bookmarks', 'https://'],
		['gitea', 'https://github.com/ann/bookmarks', 'choose GitHub'],
		['gitea', 'ann/bookmarks', 'whole address'],
		['gitea', 'http://git.test/ann/bookmarks', 'https://'],
		['gitea', 'https://ann:secret@git.test/ann/bookmarks', 'out of the address'],
		['gitea', 'https://', "isn't a web address"]
	] as const)('turns down %s %j', (kind, typed, why) => expect(() => repoAddress(kind, typed)).toThrow(why));

	it('names the repository', () => expect(repoName('https://home.test/gitea/ann/bookmarks')).toBe('ann/bookmarks'));
});

describe('gitHost', () => {
	const on = (kind: 'github' | 'gitea', url: string, fetch = fakeGitHost(kind).fetch, token = 'good-token') => gitHost(kind, fetch, async () => ({ url, token }), { unreachable: 'No answer.' });

	it("calls GitHub's API host, and the server's own under its folder", async () => {
		const asked: string[] = [];
		const fetch = async (url: string) => {
			asked.push(url);
			return new Response('{"private":true}');
		};
		await on('github', 'https://github.com/ann/bookmarks', fetch).repo();
		await on('gitea', 'https://home.test/gitea/ann/bookmarks', fetch).repo();
		expect(asked).toEqual(['https://api.github.com/repos/ann/bookmarks', 'https://home.test/gitea/api/v1/repos/ann/bookmarks']);
	});

	it('says when it is out of reach, when requests are limited, and when the address is another website', async () => {
		const url = 'https://git.test/ann/bookmarks';
		await expect(on('gitea', url, async () => Promise.reject(new TypeError('Failed to fetch'))).repo()).rejects.toThrow('No answer.');
		const limited = async () => new Response('{"message":"API rate limit exceeded"}', { status: 403 });
		await expect(on('github', 'https://github.com/ann/bookmarks', limited).canWrite()).rejects.toThrow('turning requests away');
		await expect(on('gitea', url, async () => new Response('<html>')).repo()).rejects.toThrow("isn't a Gitea or Forgejo server");
	});
});
