/**
 * The stand-in WebDAV server (src/lib/core/fake-webdav.ts) behind a local HTTPS server, for browser tests: the app
 * takes only https addresses. Make a throwaway certificate first, and have the browser ignore certificate errors:
 *
 *   openssl req -x509 -newkey rsa:2048 -nodes -days 30 -subj /CN=localhost -keyout key.pem -out cert.pem
 *   node scripts/fake-webdav-server.ts key.pem cert.pem [port]       (default 5222)
 *
 * The folder is https://localhost:5222/dav/, the username ann and the password "test". Besides WebDAV it answers GET
 * /_files (the files' texts), POST /_reset, POST /_fail?status=507&n=1 (the next n calls fail), and
 * POST /_set?cors=off&etags=none&conditions=off&readOnly=on&password=other (how it behaves from now on).
 */
import { readFileSync } from 'node:fs';
import { createServer } from 'node:https';
import { fakeWebdav, type FakeDavOptions } from '../src/lib/core/fake-webdav.ts';

const [keyFile, certFile, portText] = process.argv.slice(2);
if (!keyFile || !certFile) throw new Error('Usage: node scripts/fake-webdav-server.ts key.pem cert.pem [port]');
const port = Number(portText ?? 5222);
const fresh = () => fakeWebdav({ password: 'test' });
let dav = fresh();
let cors = true;

const server = createServer({ key: readFileSync(keyFile), cert: readFileSync(certFile) }, async (req, res) => {
	const chunks: Buffer[] = [];
	for await (const c of req) chunks.push(c as Buffer);
	const url = new URL(req.url ?? '/', `https://localhost:${port}`);
	const send = (status: number, text: string | null, headers: Record<string, string> = {}) => {
		// As the servers that allow web apps answer; the ETag header stays hidden from pages, as it is by default.
		const allow = cors ? { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Methods': '*', 'Access-Control-Allow-Headers': 'Authorization, Content-Type, Depth, If-Match, If-None-Match' } : {};
		res.writeHead(status, { ...headers, ...allow });
		res.end(text);
	};
	const q = url.searchParams;
	if (url.pathname === '/_files') return send(200, JSON.stringify(dav.texts(), null, 1), { 'Content-Type': 'application/json' });
	if (url.pathname === '/_reset') {
		dav = fresh();
		cors = true;
		return send(200, 'reset');
	}
	if (url.pathname === '/_fail') {
		dav.fail(Number(q.get('status') ?? 500), Number(q.get('n') ?? 1));
		return send(200, 'ok');
	}
	if (url.pathname === '/_set') {
		if (q.has('cors')) cors = q.get('cors') !== 'off';
		if (q.has('conditions')) dav.options.conditions = q.get('conditions') !== 'off';
		if (q.has('readOnly')) dav.options.readOnly = q.get('readOnly') === 'on';
		if (q.has('etags')) dav.options.etags = q.get('etags') as FakeDavOptions['etags'];
		if (q.has('password')) dav.options.password = q.get('password')!;
		return send(200, 'ok');
	}
	// The browser's permission check carries no sign-in. Servers that don't allow web apps ask it for one.
	if (req.method === 'OPTIONS') return send(cors ? 204 : 401, null);
	const headers = new Headers();
	for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string' && !k.startsWith(':')) headers.set(k, v);
	const answer = await dav.fetch(url.href, { method: req.method, headers, body: chunks.length ? Buffer.concat(chunks).toString('utf8') : undefined });
	send(answer.status, answer.status === 204 ? null : await answer.text(), Object.fromEntries(answer.headers));
});
server.listen(port, '127.0.0.1', () => console.log(`fake WebDAV on https://localhost:${port}/dav/`));
