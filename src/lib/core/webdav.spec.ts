import { describe, expect, it } from 'vitest';
import { fakeWebdav } from '#lib/core/fake-webdav.ts';
import { RemoteError } from '#lib/core/remote-error.ts';
import { davEntries, folderAddress, webdav } from '#lib/core/webdav.ts';

const account = async () => ({ url: 'https://dav.test/dav/', user: 'ann', password: 'pässword' });
const unreachable = 'No answer.';

describe('folderAddress', () => {
	it('fills in https and the closing slash, and drops what is not part of the folder', () => {
		expect(folderAddress(' cloud.test/remote.php/dav/files/ann/My Bookmarks ')).toBe('https://cloud.test/remote.php/dav/files/ann/My%20Bookmarks/');
		expect(folderAddress('https://cloud.test:8443/dav/?x=1#y')).toBe('https://cloud.test:8443/dav/');
	});

	it('says what is wrong with an address it cannot use', () => {
		expect(() => folderAddress(' ')).toThrow('Enter the address');
		expect(() => folderAddress('https://')).toThrow("isn't a web address");
		expect(() => folderAddress('http://nas.test/dav/')).toThrow('https://');
		expect(() => folderAddress('https://ann:secret@cloud.test/')).toThrow('Leave the username and password out');
	});
});

describe('davEntries', () => {
	it('reads full addresses, encoded names, any prefix, CDATA and properties the server lacks', () => {
		const xml = `<?xml version="1.0"?>
<D:multistatus xmlns:D="DAV:" xmlns:lp1="DAV:">
<D:response><D:href>https://dav.test/dav/My%20files/</D:href><D:propstat><D:prop><lp1:resourcetype><D:collection/></lp1:resourcetype></D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat><D:propstat><D:prop><D:getetag/></D:prop><D:status>HTTP/1.1 404 Not Found</D:status></D:propstat></D:response>
<D:response xmlns:x="y"><D:href>/dav/My%20files/a&amp;b%zz.json</D:href><D:propstat><D:prop><lp1:resourcetype/><lp1:getlastmodified>Fri, 25 Dec 2026 10:00:00 GMT</lp1:getlastmodified><lp1:getetag><![CDATA["1a-2b"]]></lp1:getetag></D:prop></D:propstat></D:response>
</D:multistatus>`;
		expect(davEntries(xml)).toEqual([
			{ name: 'My files', etag: null, modified: null, folder: true },
			{ name: 'a&b%zz.json', etag: '"1a-2b"', modified: '2026-12-25T10:00:00.000Z', folder: false }
		]);
	});
});

describe('webdav', () => {
	it('sends the sign-in as UTF-8, without cookies, and never through a cache', async () => {
		const server = fakeWebdav();
		const sent: RequestInit[] = [];
		const dav = webdav((url, init) => (sent.push(init!), server.fetch(url, init)), account, { unreachable });
		expect(await dav.find('')).toMatchObject({ folder: true });
		expect(sent[0]).toMatchObject({ credentials: 'omit', cache: 'no-store' });
	});

	it('says what to do for each kind of refusal', async () => {
		const server = fakeWebdav();
		const dav = webdav(server.fetch, account, { unreachable });
		for (const [status, words] of [[401, 'username or password'], [403, "didn't allow"], [507, 'no space'], [500, '(500)']] as const) {
			server.fail(status);
			const error = await dav.put('a.json', '1', 'always').catch((e: unknown) => e);
			expect(error).toBeInstanceOf(RemoteError);
			expect(error).toMatchObject({ status, message: expect.stringContaining(words) as string });
		}
	});

	it('gives the words it was handed when the server cannot be reached', async () => {
		const dav = webdav(async () => Promise.reject(new TypeError('Failed to fetch')), account, { unreachable });
		await expect(dav.find('')).rejects.toThrow('No answer.');
	});

	it('waits for a locked file, and gives up after a few tries', async () => {
		const server = fakeWebdav();
		const waits: number[] = [];
		const dav = webdav(server.fetch, account, { unreachable, wait: async (ms) => void waits.push(ms) });
		server.fail(423, 2);
		expect(await dav.put('a.json', '1', 'always')).toBe(true);
		expect(waits).toHaveLength(2);
		server.fail(423, 5);
		await expect(dav.put('a.json', '2', 'always')).rejects.toThrow('locked');
		expect(server.texts()).toEqual({ 'a.json': '1' });
	});

	it('makes a folder once', async () => {
		const server = fakeWebdav();
		const dav = webdav(server.fetch, account, { unreachable });
		await dav.makeFolder('Backups/');
		await dav.makeFolder('Backups/');
		expect(server.calls.filter((c) => c.startsWith('MKCOL'))).toHaveLength(1);
	});
});
