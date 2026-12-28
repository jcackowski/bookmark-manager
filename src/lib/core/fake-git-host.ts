import type { Fetch } from '#lib/core/drive.ts';
import type { GitKind } from '#lib/core/git-host.ts';

/**
 * A stand-in Git host for tests: one repository in memory, ann/bookmarks, with a token that can write and one that can
 * only read. It answers the contents API as GitHub or as Gitea does (tried on both, December 2026).
 */

export interface FakeGitOptions {
	token: string;
	readToken: string;
	private: boolean;
	archived: boolean;
	/** How many listings after a write still show the file as it was before. */
	lag: number;
	/** What the host says when it refuses every write, as a protected branch does; '' to take them. */
	protected: string;
}

const NAME = 'ann/bookmarks';
const BIG = 1_000_000;
const bytesOf = (b64: string) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));

export function fakeGitHost(kind: GitKind, options: Partial<FakeGitOptions> = {}) {
	const now: FakeGitOptions = { token: 'good-token', readToken: 'read-token', private: true, archived: false, lag: 0, protected: '', ...options };
	const base = kind === 'github' ? '/repos/' : '/api/v1/repos/';
	let files = new Map<string, { text: string; sha: string }>();
	/** The files before the last write, shown while `behind` is above 0. */
	let old = files;
	let behind = 0;
	const blobs = new Map<string, string>();
	const commits: string[] = [];
	const calls: string[] = [];
	const failNext: number[] = [];
	let collide = 0;
	let count = 0;
	const answer = (status: number, body: unknown) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
	const no = (status: number, message: string) => answer(status, { message });

	function change(message: string, edit: (next: typeof files) => void) {
		old = files;
		behind = now.lag;
		files = new Map(files);
		edit(files);
		commits.push(message);
	}
	const save = (path: string, text: string, message = 'By hand') => {
		const sha = (++count).toString(16).padStart(40, '0');
		blobs.set(sha, text);
		change(message, (next) => next.set(path, { text, sha }));
		return sha;
	};

	const fetch: Fetch = async (input, init = {}) => {
		const method = init.method ?? 'GET';
		const headers = new Headers(init.headers);
		const path = decodeURIComponent(new URL(input).pathname);
		calls.push(`${method} ${path}`);
		const fail = failNext.shift();
		if (fail) return no(fail, 'Fake failure');
		if (!path.startsWith(base)) return answer(200, '<html>A website</html>');
		const token = (headers.get('Authorization') ?? '').replace(/^Bearer /, '');
		if (token !== now.token && token !== now.readToken) return no(401, 'Bad credentials');
		const rest = path.slice(base.length);
		if (rest !== NAME && !rest.startsWith(`${NAME}/`)) return no(404, 'Not Found');
		const [what = '', ...inside] = rest.slice(NAME.length + 1).split('/');
		const file = inside.join('/');
		// Both report the person's own permissions here, whatever the token's are.
		if (!what) return answer(200, { full_name: NAME, private: now.private, archived: now.archived, permissions: { push: true } });
		if (what === 'git' && kind === 'github') {
			const text = blobs.get(inside[1] ?? '');
			return text === undefined ? no(404, 'Not Found') : answer(200, headers.get('Accept')?.includes('raw') ? text : { encoding: 'base64' });
		}
		if (what === 'raw' && kind === 'gitea') return files.has(file) ? answer(200, files.get(file)!.text) : no(404, 'object does not exist');
		if (what !== 'contents') return no(404, 'Not Found');
		if (method === 'GET') {
			const shown = behind > 0 ? old : files;
			if (behind > 0) behind--;
			const dated = kind === 'gitea' ? { last_committer_date: '2026-01-01T07:00:00-05:00' } : {};
			const one = shown.get(file);
			if (one) return answer(200, { name: file, sha: one.sha, type: 'file', content: one.text.length > BIG ? '' : 'aGk=' });
			const under = file && `${file}/`;
			const names = new Set([...shown.keys()].filter((p) => p.startsWith(under)).map((p) => p.slice(under.length).split('/')[0]!));
			if (!names.size) return no(404, shown.size ? 'Not Found' : 'This repository is empty.');
			return answer(200, [...names].map((name) => (shown.has(under + name) ? { name, sha: shown.get(under + name)!.sha, type: 'file', ...dated } : { name, sha: 'd'.repeat(40), type: 'dir', ...dated })));
		}
		if (token !== now.token) return no(403, 'Resource not accessible by personal access token');
		const { sha, content, message } = JSON.parse(String(init.body)) as { sha?: string; content?: string; message: string };
		const there = files.get(file);
		if (collide > 0 && file !== 'bookmark-manager-write-check') {
			collide--;
			return kind === 'github' ? no(409, 'is at 1a2b but expected 3c4d') : no(403, "cannot lock ref 'refs/heads/main': is at 1a2b but expected 3c4d");
		}
		const stale = () => no(kind === 'github' ? 409 : 422, `${file} does not match ${sha}`);
		if (method === 'DELETE') {
			if (!there) return no(404, 'Not Found');
			if (sha !== there.sha) return stale();
			change(message, (next) => next.delete(file));
			return answer(200, { content: null });
		}
		if (now.protected) return no(kind === 'github' ? 409 : 422, now.protected);
		if (method === 'POST' && kind === 'github') return no(404, 'Not Found');
		if (there && !(method === 'PUT' && sha)) return no(422, "\"sha\" wasn't supplied.");
		if (there && sha !== there.sha) return stale();
		if (!there && method === 'PUT' && (sha || kind === 'gitea')) return no(kind === 'github' ? 409 : 422, 'No such file');
		return answer(there ? 200 : 201, { content: { sha: save(file, new TextDecoder().decode(bytesOf(content!)), message) } });
	};

	return {
		fetch,
		calls,
		/** The messages of the commits made, oldest first. */
		commits,
		/** How it behaves; change it to test another kind of host. */
		options: now,
		texts: () => Object.fromEntries([...files].map(([p, f]) => [p, f.text])),
		put: (path: string, text: string) => void save(path, text),
		drop: (path: string) => change('By hand', (next) => next.delete(path)),
		/** The next `n` commits meet another one being made, and are refused. */
		collide: (n: number) => void (collide = n),
		/** The next `n` calls fail with this status. */
		fail(status: number, n = 1) {
			for (let i = 0; i < n; i++) failNext.push(status);
		}
	};
}
