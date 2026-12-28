import type { Fetch } from '#lib/core/drive.ts';
import { RemoteError } from '#lib/core/remote-error.ts';

/**
 * The few calls the app makes to a Git host's "contents" API, against one repository on its default branch: GitHub, and
 * Gitea or Forgejo, which copied that API with some differences. Each write is a commit. Every call carries the
 * person's token, so only https addresses are taken.
 */

/** `gitea` is Forgejo too: it began as a copy of Gitea and answers the same calls. */
export type GitKind = 'github' | 'gitea';

/** Which repository, and the token that opens it. `url` is the repository's own page, with no slash at the end. */
export interface GitAccount {
	url: string;
	token: string;
}

/** What the host says of one file or folder. */
export interface GitEntry {
	name: string;
	/** The Git hash of its contents. */
	sha: string;
	/** When it last changed, ISO; null where the host doesn't say (GitHub). */
	modified: string | null;
	folder: boolean;
}

/** How a write went: the file's new hash, or what the host said when it refused because of the hash sent. */
export type GitPut = { sha: string } | { refused: string };

export interface GitHost {
	/** The repository's settings; null when it isn't there or the token can't see it. */
	repo(): Promise<{ private: boolean; archived: boolean } | null>;
	/** Whether the token may change files, found without making a commit. */
	canWrite(): Promise<boolean>;
	/** What's in a folder ('' for the top); null when it isn't there, as in a repository with no commits. */
	list(folder: string): Promise<GitEntry[] | null>;
	/** The text of a file whose hash is `sha`, or null when it isn't there. Some hosts give the newest text instead. */
	read(path: string, sha: string): Promise<string | null>;
	/** Saves a file as one commit: over the version whose hash is `over`, or as a new file when that's null. */
	put(path: string, text: string, message: string, over: string | null): Promise<GitPut>;
	/** Deletes a file as one commit; one already gone is fine. */
	remove(path: string, sha: string, message: string): Promise<void>;
}

const GITHUB = 'https://github.com/';
const EXAMPLE: Record<GitKind, string> = { github: 'https://github.com/ann/bookmarks', gitea: 'https://git.example.com/ann/bookmarks' };

/** The repository address someone typed, as the one to use. Throws, saying what's wrong, when it can't be one. */
export function repoAddress(kind: GitKind, typed: string): string {
	let text = typed.trim();
	if (!text) throw new Error('Enter the address of the repository.');
	// GitHub's short form, ann/bookmarks.
	if (kind === 'github' && /^[\w.-]+\/[\w.-]+$/.test(text) && !/^(www\.)?github\.com\//i.test(text)) text = GITHUB + text;
	let url: URL;
	try {
		url = new URL(/^[a-z][a-z\d+.-]*:\/\//i.test(text) ? text : `https://${text}`);
	} catch {
		throw new Error(`That isn't a web address. It should look like ${EXAMPLE[kind]}.`);
	}
	if (url.protocol !== 'https:') throw new Error('The address has to start with https://, since your token is sent with every request.');
	if (url.username || url.password) throw new Error('Leave the username and password out of the address, and enter the token below.');
	const onGitHub = /^(www\.)?github\.com$/.test(url.hostname);
	if (kind === 'github' && !onGitHub) throw new Error("That isn't a github.com address. For your own server, go back and choose Gitea or Forgejo.");
	if (kind === 'gitea' && onGitHub) throw new Error('That repository is on GitHub. Go back and choose GitHub.');
	const parts = url.pathname.split('/').filter(Boolean);
	if (parts.length < 2) throw new Error(`Enter the whole address of the repository, such as ${EXAMPLE[kind]}.`);
	// A page inside a GitHub repository is as good as its front page. Another server may itself be in a folder, so there
	// the repository is what the address ends with.
	const [owner, name] = kind === 'github' ? parts : parts.slice(-2);
	const base = kind === 'github' ? GITHUB : `${url.origin}/${parts.slice(0, -2).map((p) => `${p}/`).join('')}`;
	return `${base}${owner}/${name!.replace(/\.git$/i, '')}`;
}

/** The repository's owner and name, as in "ann/bookmarks". */
export const repoName = (url: string) => url.split('/').slice(-2).map(decodeURIComponent).join('/');

/** Where a repository's API calls go. */
function apiOf(kind: GitKind, url: string): string {
	const parts = url.split('/');
	const repo = parts.slice(-2).join('/');
	return kind === 'github' ? `https://api.github.com/repos/${repo}` : `${parts.slice(0, -2).join('/')}/api/v1/repos/${repo}`;
}

/** Text as base64 of its UTF-8, in steps, since a large file is too many arguments for one call. */
function base64(text: string): string {
	const bytes = new TextEncoder().encode(text);
	let out = '';
	for (let i = 0; i < bytes.length; i += 0x8000) out += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
	return btoa(out);
}

/** The path deleted to see whether the token may write; it never exists, so nothing is. */
const WRITE_CHECK = 'bookmark-manager-write-check';
const NO_SHA = '0'.repeat(40);

export interface GitHostOptions {
	/** What to say when the host can't be reached; the browser doesn't tell the app why. */
	unreachable: string;
	/** How long to wait for an answer. */
	timeout?: number;
	/** Waits before trying again a commit that met another one. */
	wait?: (ms: number) => Promise<void>;
}

/** How long to wait each time a commit meets another one being made, give or take, so two devices don't keep meeting. */
const BUSY_MS = [300, 1000, 2500];

/**
 * Whether a commit was turned down only because another one, to any file, was made at the same moment: GitHub says so
 * with 409, Gitea and Forgejo with 403 (tried on each, December 2026). The file's hash still guards the next try.
 */
const metAnother = (answer: Answer) => (answer.status === 409 || answer.status === 403) && /cannot lock ref|incorrect old value|is at \S+ but expected/i.test(said(answer));

interface Answer {
	status: number;
	text: string;
}

/** The host's own explanation in an answer, or ''. */
function said({ text }: Answer): string {
	try {
		const { message } = JSON.parse(text) as { message?: unknown };
		return typeof message === 'string' ? message.trim() : '';
	} catch {
		return '';
	}
}

/** An error answer, in words that say what to do. */
function refused(kind: GitKind, answer: Answer): RemoteError {
	const host = kind === 'github' ? 'GitHub' : 'The server';
	const { status } = answer;
	const why = said(answer);
	const wait = `${host} is turning requests away for now. Try again in a few minutes.`;
	const words: Record<number, string> = {
		401: `${host} didn't accept the token. It may be mistyped, expired or deleted.`,
		403: /rate limit/i.test(why) ? wait : `${host} didn't allow that. Check that the token can change files in this repository.`,
		404: "The repository isn't there any more, or the token can't see it.",
		413: `The bookmarks file is larger than ${kind === 'github' ? 'GitHub' : 'the server'} takes.`,
		409: `${host} was busy with other changes to the repository. Try again in a moment.`,
		423: 'The repository is archived, so it can be read but not changed.',
		429: wait
	};
	return new RemoteError(status, words[status] ?? `${host} answered with an error (${status}${why ? `: ${why}` : ''}).`);
}

const ok = (status: number) => status >= 200 && status < 300;

/** The calls to the repository `account` gives, with its token. */
export function gitHost(kind: GitKind, fetcher: Fetch, account: () => Promise<GitAccount>, { unreachable, timeout = 60_000, wait = (ms) => new Promise((done) => setTimeout(done, ms)) }: GitHostOptions): GitHost {
	async function call(method: string, path: string, { body, accept = 'application/json' }: { body?: object; accept?: string } = {}): Promise<Answer> {
		const { url, token } = await account();
		try {
			const res = await fetcher(apiOf(kind, url) + path, {
				method,
				headers: { Authorization: `Bearer ${token}`, Accept: accept, ...(body ? { 'Content-Type': 'application/json' } : {}) },
				body: body && JSON.stringify(body),
				// The sign-in is in the header, so no cookies. GitHub lets answers be kept for a minute, which would hide changes.
				credentials: 'omit',
				cache: 'no-store',
				signal: AbortSignal.timeout(timeout)
			});
			return { status: res.status, text: await res.text() };
		} catch {
			throw new Error(unreachable);
		}
	}
	/** A call that makes a commit, tried again when it met another one. */
	async function commit(...request: Parameters<typeof call>): Promise<Answer> {
		for (const ms of BUSY_MS) {
			const answer = await call(...request);
			if (!metAnother(answer)) return answer;
			await wait(ms * (0.5 + Math.random()));
		}
		const answer = await call(...request);
		return metAnother(answer) ? { ...answer, status: 409 } : answer;
	}
	function json<T>(answer: Answer): T {
		try {
			return JSON.parse(answer.text) as T;
		} catch {
			throw new RemoteError(answer.status, kind === 'github' ? "GitHub's answer couldn't be read. Try again in a few minutes." : "That address answered, but it isn't a Gitea or Forgejo server.");
		}
	}
	const contents = (path: string) => `/contents${path && `/${path.split('/').map(encodeURIComponent).join('/')}`}`;

	return {
		async repo() {
			const answer = await call('GET', '');
			if (answer.status === 404) return null;
			if (!ok(answer.status)) throw refused(kind, answer);
			const r = json<{ private?: boolean; archived?: boolean }>(answer);
			return { private: r.private === true, archived: r.archived === true };
		},
		async canWrite() {
			// The permissions a repository lists are the person's own, not the token's, so ask for a change that can't happen.
			const answer = await call('DELETE', contents(WRITE_CHECK), { body: { message: 'Check access', sha: NO_SHA } });
			if (answer.status === 403 && !/rate limit/i.test(said(answer))) return false;
			if ([401, 403, 429].includes(answer.status) || answer.status >= 500) throw refused(kind, answer);
			return true;
		},
		async list(folder) {
			const answer = await call('GET', contents(folder));
			if (answer.status === 404) return null;
			if (!ok(answer.status)) throw refused(kind, answer);
			const found = json<{ name: string; sha: string; type: string; last_committer_date?: string }[]>(answer);
			return found.map((e) => {
				const time = Date.parse(e.last_committer_date ?? '');
				return { name: e.name, sha: e.sha, folder: e.type === 'dir', modified: Number.isNaN(time) ? null : new Date(time).toISOString() };
			});
		},
		async read(path, sha) {
			// A file's own entry leaves out the text of one over 1 MB on GitHub, and of a large blob on Gitea.
			const answer = kind === 'github' ? await call('GET', `/git/blobs/${sha}`, { accept: 'application/vnd.github.raw+json' }) : await call('GET', `/raw/${path.split('/').map(encodeURIComponent).join('/')}`, { accept: '*/*' });
			if (answer.status === 404) return null;
			if (!ok(answer.status)) throw refused(kind, answer);
			return answer.text;
		},
		async put(path, text, message, over) {
			const body = { message, content: base64(text), ...(over === null ? {} : { sha: over }) };
			// GitHub makes and changes files with the same call; Gitea has one for each.
			const answer = await commit(kind === 'gitea' && over === null ? 'POST' : 'PUT', contents(path), { body });
			// For a hash that's out of date GitHub answers 409 and Gitea 422; for a file that turns out to exist, both 422.
			if (answer.status === 409 || answer.status === 422) return { refused: said(answer) };
			if (!ok(answer.status)) throw refused(kind, answer);
			return { sha: json<{ content: { sha: string } }>(answer).content.sha };
		},
		async remove(path, sha, message) {
			const answer = await commit('DELETE', contents(path), { body: { message, sha } });
			if (!ok(answer.status) && answer.status !== 404) throw refused(kind, answer);
		}
	};
}
