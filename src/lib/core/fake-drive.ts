import type { Fetch } from '#lib/core/drive.ts';

/**
 * A stand-in for the part of the Google Drive v3 API the app uses, for tests: files in memory, queries by name and
 * private property, multipart and plain uploads, trash. It checks that every call carries a bearer token, and can
 * be told to refuse the next calls (to test expired sign-ins and errors).
 */

export interface FakeFile {
	id: string;
	name: string;
	mimeType: string;
	parents: string[];
	appProperties: Record<string, string>;
	content: string;
	createdTime: string;
	modifiedTime: string;
	trashed: boolean;
}

export function fakeDrive() {
	const files = new Map<string, FakeFile>();
	let next = 0;
	let clock = 0;
	const calls: string[] = [];
	const failNext: { status: number; message: string }[] = [];
	const time = () => new Date(Date.UTC(2026, 0, 1, 0, 0, clock++)).toISOString();
	const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
	const error = (status: number, message: string) => json({ error: { code: status, message } }, status);
	const meta = (f: FakeFile) => ({ id: f.id, name: f.name, modifiedTime: f.modifiedTime, appProperties: f.appProperties });

	function matches(f: FakeFile, q: string): boolean {
		for (const clause of q.split(/\s+and\s+(?![^{]*\})/)) {
			const prop = /^appProperties has \{ key='((?:[^'\\]|\\.)*)' and value='((?:[^'\\]|\\.)*)' \}$/.exec(clause.trim());
			const name = /^name = '((?:[^'\\]|\\.)*)'$/.exec(clause.trim());
			const unescape = (s: string) => s.replace(/\\(.)/g, '$1');
			if (prop) {
				if (f.appProperties[unescape(prop[1]!)] !== unescape(prop[2]!)) return false;
			} else if (name) {
				if (f.name !== unescape(name[1]!)) return false;
			} else if (clause.trim() === 'trashed = false') {
				if (f.trashed) return false;
			} else {
				throw new Error(`fake drive: unsupported query clause ${clause}`);
			}
		}
		return true;
	}

	function multipart(contentType: string, body: string): { metadata: Partial<FakeFile>; content: string } {
		const boundary = /boundary=(\S+)/.exec(contentType)?.[1];
		if (!boundary) throw new Error('fake drive: multipart without boundary');
		const parts = body.split(`--${boundary}`).slice(1, -1).map((p) => p.replace(/^\r\n/, '').replace(/\r\n$/, ''));
		const bodyOf = (part: string) => part.slice(part.indexOf('\r\n\r\n') + 4);
		return { metadata: JSON.parse(bodyOf(parts[0]!)) as Partial<FakeFile>, content: bodyOf(parts[1]!) };
	}

	function create(metadata: Partial<FakeFile>, content: string): FakeFile {
		const now = time();
		const f: FakeFile = { id: `file${++next}`, name: metadata.name ?? 'Untitled', mimeType: metadata.mimeType ?? 'text/plain', parents: metadata.parents ?? ['root'], appProperties: metadata.appProperties ?? {}, content, createdTime: now, modifiedTime: now, trashed: false };
		files.set(f.id, f);
		return f;
	}

	const fetch: Fetch = async (input, init = {}) => {
		const url = new URL(input);
		const method = init.method ?? 'GET';
		const headers = new Headers(init.headers);
		calls.push(`${method} ${url.pathname}`);
		if (!/^Bearer \S+$/.test(headers.get('Authorization') ?? '')) return error(401, 'Request is missing required authentication credential.');
		const fail = failNext.shift();
		if (fail) return error(fail.status, fail.message);
		const body = typeof init.body === 'string' ? init.body : '';
		const path = url.pathname;

		if (method === 'GET' && path === '/drive/v3/files') {
			const q = url.searchParams.get('q') ?? 'trashed = false';
			const found = [...files.values()].filter((f) => matches(f, q)).sort((a, b) => (a.createdTime < b.createdTime ? -1 : 1));
			return json({ files: found.map(meta) });
		}
		const one = /^\/(?:upload\/)?drive\/v3\/files\/([^/]+)$/.exec(path);
		if (method === 'POST' && path === '/drive/v3/files') return json(meta(create(JSON.parse(body) as Partial<FakeFile>, '')));
		if (method === 'POST' && path === '/upload/drive/v3/files' && url.searchParams.get('uploadType') === 'multipart') {
			const { metadata, content } = multipart(headers.get('Content-Type') ?? '', body);
			return json(meta(create(metadata, content)));
		}
		if (one) {
			const f = files.get(decodeURIComponent(one[1]!));
			if (!f) return error(404, 'File not found.');
			if (method === 'GET' && url.searchParams.get('alt') === 'media') return new Response(f.content, { status: 200 });
			if (method === 'PATCH' && path.startsWith('/upload/') && url.searchParams.get('uploadType') === 'media') {
				f.content = body;
				f.modifiedTime = time();
				return json(meta(f));
			}
			if (method === 'PATCH') {
				Object.assign(f, JSON.parse(body) as Partial<FakeFile>);
				f.modifiedTime = time();
				return json(meta(f));
			}
		}
		return error(400, `fake drive: unsupported ${method} ${path}`);
	};

	return {
		fetch,
		files,
		calls,
		/** The next `n` calls fail with this status. */
		fail(status: number, message = 'Fake failure', n = 1) {
			for (let i = 0; i < n; i++) failNext.push({ status, message });
		},
		live: () => [...files.values()].filter((f) => !f.trashed)
	};
}
