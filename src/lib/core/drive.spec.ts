import { describe, expect, it } from 'vitest';
import { createJson, findByName, readJson, type Fetch } from '#lib/core/drive.ts';
import { RemoteError } from '#lib/core/remote-error.ts';

function recorder(reply: (url: string, init?: RequestInit) => Response) {
	const calls: { url: string; init?: RequestInit }[] = [];
	const fetcher: Fetch = async (url, init) => {
		calls.push({ url, init });
		return reply(url, init);
	};
	return { calls, fetcher };
}
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

describe('drive', () => {
	it('creates a JSON file with a multipart upload and the token', async () => {
		const { calls, fetcher } = recorder(() => json({ id: 'f1', name: 'test.json', modifiedTime: 't' }));
		expect(await createJson(fetcher, 'tok', 'test.json', { a: 1 })).toEqual({ id: 'f1', name: 'test.json', modifiedTime: 't' });
		const { url, init } = calls[0]!;
		expect(url).toBe('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime');
		expect(init?.method).toBe('POST');
		const headers = init?.headers as Record<string, string>;
		expect(headers.Authorization).toBe('Bearer tok');
		const boundary = /boundary=(\S+)/.exec(headers['Content-Type']!)![1]!;
		const parts = String(init?.body).split(`--${boundary}`);
		expect(parts[1]).toContain('{"name":"test.json","mimeType":"application/json"}');
		expect(parts[2]).toContain('{"a":1}');
		expect(parts[3]).toBe('--\r\n');
	});

	it('finds files by name, quoting the name safely', async () => {
		const { calls, fetcher } = recorder(() => json({ files: [{ id: 'f1', name: "it's", modifiedTime: 't' }] }));
		expect(await findByName(fetcher, 'tok', "it's")).toHaveLength(1);
		expect(new URL(calls[0]!.url).searchParams.get('q')).toBe("name = 'it\\'s' and trashed = false");
	});

	it('reads a file and reports Drive errors with their message', async () => {
		const ok = recorder(() => json({ hello: 'drive' }));
		expect(await readJson(ok.fetcher, 'tok', 'f1')).toEqual({ hello: 'drive' });
		expect(ok.calls[0]!.url).toBe('https://www.googleapis.com/drive/v3/files/f1?alt=media');
		const bad = recorder(() => json({ error: { message: 'Invalid Credentials' } }, 401));
		await expect(readJson(bad.fetcher, 'tok', 'f1')).rejects.toThrow(RemoteError);
		await expect(readJson(bad.fetcher, 'tok', 'f1')).rejects.toThrow(/401: Invalid Credentials/);
	});
});
