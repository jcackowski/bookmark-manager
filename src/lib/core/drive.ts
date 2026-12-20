/**
 * The few Google Drive v3 calls sync needs. With the drive.file scope the app sees only files it made (or that the
 * person opened with it), so listing finds nothing else of theirs.
 */

const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

export interface DriveFile {
	id: string;
	name: string;
	modifiedTime: string;
	/** The app's private properties, when asked for. */
	appProperties?: Record<string, string>;
}

export const FOLDER_MIME = 'application/vnd.google-apps.folder';
const FIELDS = 'id,name,modifiedTime';

export class DriveError extends Error {
	constructor(
		readonly status: number,
		message: string
	) {
		super(message);
		this.name = 'DriveError';
	}
}

async function call(fetcher: Fetch, token: string, url: string, init: RequestInit = {}): Promise<Response> {
	const res = await fetcher(url, { ...init, headers: { ...init.headers, Authorization: `Bearer ${token}` } });
	if (!res.ok) {
		let detail = res.statusText;
		try {
			detail = ((await res.json()) as { error?: { message?: string } }).error?.message ?? detail;
		} catch {
			/* the body wasn't JSON */
		}
		throw new DriveError(res.status, `Google Drive answered ${res.status}: ${detail}`);
	}
	return res;
}

/** Makes a JSON file in the top of the person's Drive and returns it. */
export async function createJson(fetcher: Fetch, token: string, name: string, content: unknown): Promise<DriveFile> {
	const boundary = `bm${crypto.randomUUID()}`;
	const body = [`--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify({ name, mimeType: 'application/json' }), `--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify(content), `--${boundary}--`, ''].join('\r\n');
	const res = await call(fetcher, token, `${UPLOAD}/files?uploadType=multipart&fields=id,name,modifiedTime`, {
		method: 'POST',
		headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
		body
	});
	return (await res.json()) as DriveFile;
}

/** The app's files with this name, newest first. */
export async function findByName(fetcher: Fetch, token: string, name: string): Promise<DriveFile[]> {
	const q = new URLSearchParams({ q: `name = '${name.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}' and trashed = false`, fields: 'files(id,name,modifiedTime)', orderBy: 'modifiedTime desc', spaces: 'drive' });
	const res = await call(fetcher, token, `${API}/files?${q}`);
	return ((await res.json()) as { files: DriveFile[] }).files;
}

export async function readJson(fetcher: Fetch, token: string, id: string): Promise<unknown> {
	const res = await call(fetcher, token, `${API}/files/${encodeURIComponent(id)}?alt=media`);
	return res.json();
}

/** Drive's query string literal for a value. */
export const driveString = (v: string) => `'${v.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;

/**
 * The app's files whose private property `key` is `value`, oldest first, with their private properties when
 * `withProperties`. Where they are in the Drive doesn't matter.
 */
export async function findByProperty(fetcher: Fetch, token: string, key: string, value: string, withProperties = false): Promise<DriveFile[]> {
	const fields = withProperties ? `${FIELDS},appProperties` : FIELDS;
	const q = new URLSearchParams({ q: `appProperties has { key=${driveString(key)} and value=${driveString(value)} } and trashed = false`, fields: `files(${fields})`, orderBy: 'createdTime', spaces: 'drive' });
	const res = await call(fetcher, token, `${API}/files?${q}`);
	return ((await res.json()) as { files: DriveFile[] }).files;
}

/** Makes a folder (with a private property, so it can be found again) inside `parent`, or at the top of the Drive. */
export async function createFolder(fetcher: Fetch, token: string, name: string, appProperties: Record<string, string>, parent?: string): Promise<DriveFile> {
	const res = await call(fetcher, token, `${API}/files?fields=${FIELDS}`, {
		method: 'POST',
		headers: { 'Content-Type': 'application/json; charset=UTF-8' },
		body: JSON.stringify({ name, mimeType: FOLDER_MIME, appProperties, ...(parent ? { parents: [parent] } : {}) })
	});
	return (await res.json()) as DriveFile;
}

/** Makes a text file in a folder, with private properties. */
export async function createText(fetcher: Fetch, token: string, name: string, parent: string, appProperties: Record<string, string>, text: string, mimeType = 'application/json'): Promise<DriveFile> {
	const boundary = `bm${crypto.randomUUID()}`;
	const body = [`--${boundary}`, 'Content-Type: application/json; charset=UTF-8', '', JSON.stringify({ name, mimeType, parents: [parent], appProperties }), `--${boundary}`, `Content-Type: ${mimeType}; charset=UTF-8`, '', text, `--${boundary}--`, ''].join('\r\n');
	const res = await call(fetcher, token, `${UPLOAD}/files?uploadType=multipart&fields=${FIELDS}`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
	return (await res.json()) as DriveFile;
}

export async function readText(fetcher: Fetch, token: string, id: string): Promise<string> {
	const res = await call(fetcher, token, `${API}/files/${encodeURIComponent(id)}?alt=media`);
	return res.text();
}

/** Replaces a file's content. */
export async function updateText(fetcher: Fetch, token: string, id: string, text: string, mimeType = 'application/json'): Promise<void> {
	await call(fetcher, token, `${UPLOAD}/files/${encodeURIComponent(id)}?uploadType=media&fields=${FIELDS}`, { method: 'PATCH', headers: { 'Content-Type': `${mimeType}; charset=UTF-8` }, body: text });
}

/** Moves a file to the Drive's trash (recoverable there for 30 days). */
export async function trash(fetcher: Fetch, token: string, id: string): Promise<void> {
	await call(fetcher, token, `${API}/files/${encodeURIComponent(id)}?fields=id`, { method: 'PATCH', headers: { 'Content-Type': 'application/json; charset=UTF-8' }, body: JSON.stringify({ trashed: true }) });
}
