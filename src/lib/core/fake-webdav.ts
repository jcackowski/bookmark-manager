import type { Fetch } from '#lib/core/drive.ts';

/**
 * A stand-in WebDAV server for tests: files and folders in memory under /dav/, one username and password, and the
 * ways real servers differ (`FakeDavOptions`), which can be changed while it runs.
 */

export interface FakeDavOptions {
	user: string;
	password: string;
	/** Which ETags it gives. */
	etags: 'strong' | 'weak' | 'none';
	/** Whether it refuses a write whose If-Match or If-None-Match doesn't hold; some servers don't look. */
	conditions: boolean;
	readOnly: boolean;
	/** Namespace prefix in its XML; '' for a default namespace. */
	prefix: string;
}

const ROOT = '/dav/';

export function fakeWebdav(options: Partial<FakeDavOptions> = {}) {
	const now: FakeDavOptions = { user: 'ann', password: 'pässword', etags: 'strong', conditions: true, readOnly: false, prefix: 'd', ...options };
	/** Path to text, or null for a folder, whose path ends with a slash. */
	const files = new Map<string, { text: string | null; version: number }>([[ROOT, { text: null, version: 0 }]]);
	const calls: string[] = [];
	const failNext: number[] = [];
	let version = 0;
	let clock = 0;
	const times = new Map<string, string>();
	const answer = (status: number, body: string | null = null, headers: Record<string, string> = {}) => new Response(status === 204 ? null : body, { status, headers });
	const parent = (path: string) => path.replace(/[^/]+\/?$/, '');
	const etag = (path: string) => (now.etags === 'none' ? null : `${now.etags === 'weak' ? 'W/' : ''}"v${files.get(path)!.version}"`);
	const save = (path: string, text: string | null) => {
		files.set(path, { text, version: ++version });
		times.set(path, new Date(Date.UTC(2026, 0, 1, 0, 0, clock++)).toUTCString());
	};

	function describe(path: string): string {
		const p = now.prefix ? `${now.prefix}:` : '';
		const folder = files.get(path)!.text === null;
		const tag = folder ? null : etag(path);
		return `<${p}response><${p}href>${path}</${p}href><${p}propstat><${p}prop>${tag ? `<${p}getetag>${tag.replaceAll('"', '&quot;')}</${p}getetag>` : ''}<${p}getlastmodified>${times.get(path) ?? ''}</${p}getlastmodified>${folder ? `<${p}resourcetype><${p}collection/></${p}resourcetype>` : `<${p}resourcetype/>`}</${p}prop><${p}status>HTTP/1.1 200 OK</${p}status></${p}propstat></${p}response>`;
	}

	const fetch: Fetch = async (input, init = {}) => {
		const method = init.method ?? 'GET';
		const headers = new Headers(init.headers);
		let path = new URL(input).pathname;
		calls.push(`${method} ${path}`);
		const fail = failNext.shift();
		if (fail) return answer(fail, 'Fake failure');
		const sent = new TextDecoder().decode(Uint8Array.from(atob((headers.get('Authorization') ?? '').replace(/^Basic /, '')), (c) => c.charCodeAt(0)));
		if (sent !== `${now.user}:${now.password}`) return answer(401, 'Unauthorized', { 'WWW-Authenticate': 'Basic realm="fake"' });
		if (!path.startsWith(ROOT)) return method === 'PROPFIND' ? answer(405) : answer(200, '<html>A website</html>');
		if (!files.has(path) && files.has(`${path}/`)) path += '/';
		const there = files.get(path);
		if (method === 'PROPFIND') {
			if (!there) return answer(404);
			const inside = headers.get('Depth') === '1' ? [...files.keys()].filter((f) => f !== path && parent(f) === path) : [];
			const p = now.prefix;
			return answer(207, `<?xml version="1.0"?><${p ? `${p}:` : ''}multistatus xmlns${p ? `:${p}` : ''}="DAV:">${[path, ...inside].map(describe).join('')}</${p ? `${p}:` : ''}multistatus>`, { 'Content-Type': 'application/xml' });
		}
		if (method === 'GET') return there && there.text !== null ? answer(200, there.text) : answer(404);
		if (now.readOnly) return answer(403);
		if (method === 'PUT') {
			if (!files.has(parent(path))) return answer(409);
			if (now.conditions) {
				const match = headers.get('If-Match');
				if (match !== null && (!there || match.startsWith('W/') || match !== etag(path))) return answer(412);
				if (headers.get('If-None-Match') === '*' && there) return answer(412);
			}
			save(path, String(init.body ?? ''));
			return answer(there ? 204 : 201);
		}
		if (method === 'MKCOL') {
			const folder = path.endsWith('/') ? path : `${path}/`;
			if (files.has(folder)) return answer(405);
			if (!files.has(parent(folder))) return answer(409);
			save(folder, null);
			return answer(201);
		}
		if (method === 'DELETE') {
			if (!there) return answer(404);
			for (const f of [...files.keys()]) if (f === path || (path.endsWith('/') && f.startsWith(path))) files.delete(f);
			return answer(204);
		}
		return answer(405);
	};

	return {
		fetch,
		calls,
		/** How it behaves; change it to test another kind of server. */
		options: now,
		/** The files' texts by path under the folder, folders left out. */
		texts: () => Object.fromEntries([...files].flatMap(([p, f]) => (f.text === null ? [] : [[p.slice(ROOT.length), f.text]]))),
		put: (path: string, text: string | null) => save(ROOT + path, text),
		drop: (path: string) => void files.delete(ROOT + path),
		/** The next `n` calls fail with this status. */
		fail(status: number, n = 1) {
			for (let i = 0; i < n; i++) failNext.push(status);
		}
	};
}
