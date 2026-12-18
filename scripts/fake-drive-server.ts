/**
 * The stand-in Google Drive (src/lib/core/fake-drive.ts) behind a local HTTP server, for browser tests: a Playwright
 * route sends the app's requests for www.googleapis.com and oauth2.googleapis.com here, so several browsers can sync
 * through one fake Drive with no Google account.
 *
 *   node scripts/fake-drive-server.ts [port]       (default 5216)
 *
 * Besides the Drive paths it answers POST /token (any refresh gives a new fake access token), GET /_files (every file,
 * for checks), POST /_reset, POST /_fail?status=401&n=1 (the next n Drive calls fail), and POST /_expire (token
 * refreshes answer invalid_grant, as for a revoked or expired sign-in, until the next reset).
 */
import { createServer } from 'node:http';
import { fakeDrive } from '../src/lib/core/fake-drive.ts';

const port = Number(process.argv[2] ?? 5216);
let drive = fakeDrive();
let tokens = 0;
let expired = false;

const server = createServer(async (req, res) => {
	const chunks: Buffer[] = [];
	for await (const c of req) chunks.push(c as Buffer);
	const body = Buffer.concat(chunks).toString('utf8');
	const url = new URL(req.url ?? '/', `http://127.0.0.1:${port}`);
	const send = (status: number, text: string, type = 'application/json') => {
		res.writeHead(status, { 'Content-Type': type, 'Access-Control-Allow-Origin': '*' });
		res.end(text);
	};
	if (url.pathname === '/token' && expired) return send(400, JSON.stringify({ error: 'invalid_grant', error_description: 'Token has been expired or revoked.' }));
	if (url.pathname === '/_expire') {
		expired = true;
		return send(200, '{"expired":true}');
	}
	if (url.pathname === '/token') return send(200, JSON.stringify({ access_token: `fake-access-${++tokens}`, expires_in: 3599, token_type: 'Bearer' }));
	if (url.pathname === '/_files') return send(200, JSON.stringify([...drive.files.values()], null, 1));
	if (url.pathname === '/_reset') {
		drive = fakeDrive();
		expired = false;
		return send(200, '{"reset":true}');
	}
	if (url.pathname === '/_fail') {
		drive.fail(Number(url.searchParams.get('status') ?? 500), 'Fake failure', Number(url.searchParams.get('n') ?? 1));
		return send(200, '{"ok":true}');
	}
	const headers = new Headers();
	for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v);
	const answer = await drive.fetch(`https://www.googleapis.com${url.pathname}${url.search}`, { method: req.method, headers, body: req.method === 'GET' ? undefined : body });
	send(answer.status, await answer.text(), answer.headers.get('Content-Type') ?? 'text/plain');
});
server.listen(port, '127.0.0.1', () => console.log(`fake Drive on http://127.0.0.1:${port}`));
