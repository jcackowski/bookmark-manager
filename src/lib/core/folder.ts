/**
 * A folder of files as the rest of the app sees it: browser storage (OPFS), a folder the user picked, or memory in
 * tests. Paths are relative, '/'-separated, and may not contain empty, '.' or '..' segments, so nothing can reach
 * outside the folder.
 */
export interface Folder {
	/** The file's bytes, or null when it doesn't exist. */
	read(path: string): Promise<Uint8Array | null>;
	/** Creates parent folders as needed. The file is replaced only once the write has finished. */
	write(path: string, data: Uint8Array | string): Promise<void>;
	/** Adds text to the end of a file, creating it if needed. */
	append(path: string, text: string): Promise<void>;
	/**
	 * Entries directly inside a folder ('' for the root); empty when the folder doesn't exist. With `modified`,
	 * each file also has its last-modified time, which costs a little more per file.
	 */
	list(dir: string, opts?: { modified?: boolean }): Promise<FolderEntry[]>;
	/** Removes a file, or a folder with `recursive`. Does nothing when it doesn't exist. */
	remove(path: string, opts?: { recursive?: boolean }): Promise<void>;
	/** The file's size, or null when it doesn't exist. */
	size(path: string): Promise<number | null>;
	/** Creates a folder (and its parents) if it doesn't exist yet. */
	makeDir(path: string): Promise<void>;
}

export interface FolderEntry {
	name: string;
	kind: 'file' | 'directory';
	/** When the file last changed, as a number that grows with each change; only on files listed with `modified`. */
	modified?: number;
}

/** Splits a relative path into checked segments. */
export function segments(path: string): string[] {
	if (path === '') return [];
	const parts = path.split('/');
	for (const p of parts) {
		if (p === '' || p === '.' || p === '..' || p.includes('\\')) throw new Error(`Invalid path: ${path}`);
	}
	return parts;
}

export async function readText(folder: Folder, path: string): Promise<string | null> {
	const bytes = await folder.read(path);
	return bytes === null ? null : new TextDecoder().decode(bytes);
}

/** The parsed JSON in a file, or null when the file doesn't exist. Throws when it isn't valid JSON. */
export async function readJson(folder: Folder, path: string): Promise<unknown> {
	const text = await readText(folder, path);
	return text === null ? null : JSON.parse(text);
}

/** Writes a value as indented JSON, the format of every record in the folder. */
export function writeJson(folder: Folder, path: string, value: unknown): Promise<void> {
	return folder.write(path, JSON.stringify(value, null, 2));
}

/** Every file path under a folder, recursively. */
export async function walk(folder: Folder, dir: string): Promise<string[]> {
	const out: string[] = [];
	for (const e of await folder.list(dir)) {
		const full = dir ? `${dir}/${e.name}` : e.name;
		if (e.kind === 'directory') out.push(...(await walk(folder, full)));
		else out.push(full);
	}
	return out;
}

/** Runs tasks one at a time, in the order they were queued, so folder changes never interleave. */
export function serial() {
	let last: Promise<unknown> = Promise.resolve();
	return <T>(task: () => Promise<T>): Promise<T> => {
		const run = last.then(task, task);
		last = run.catch(() => {});
		return run;
	};
}
