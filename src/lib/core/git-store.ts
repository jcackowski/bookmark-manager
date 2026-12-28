import type { BackupInfo, BackupStore } from '#lib/core/backup.ts';
import { repoName, type GitHost, type GitKind } from '#lib/core/git-host.ts';
import { FileChanged, RemoteError } from '#lib/core/remote-error.ts';
import type { RemoteStore } from '#lib/core/sync.ts';

/** The sync file and the daily backups in a Git repository: bookmarks.json at the top, and a Backups folder beside it. */

export const GIT_FILE = 'bookmarks.json';
export const GIT_BACKUPS = 'Backups';

/** Where the files are, for wording: in the repository at `url`, or in any before one is connected. */
export function gitPlaces(kind: GitKind, url: string | null) {
	const home = url ? `your repository ${repoName(url)} on ${new URL(url).host}` : kind === 'github' ? 'a private GitHub repository of yours' : 'a private repository on a Gitea or Forgejo server';
	return { home, file: home, backups: `the "${GIT_BACKUPS}" folder in ${home}` };
}

type Wait = (ms: number) => Promise<void>;
const sleep: Wait = (ms) => new Promise((done) => setTimeout(done, ms));

const backupName = (day: string) => `bookmarks-${day}.json`;
const BACKUP = /^bookmarks-(\d{4}-\d{2}-\d{2})\.json$/;

export function gitBackups(git: GitHost): BackupStore {
	const path = (id: string) => `${GIT_BACKUPS}/${id}`;
	/** Each backup's hash, which reading and deleting ask for. */
	let shas = new Map<string, string>();
	async function list(): Promise<BackupInfo[]> {
		const found = ((await git.list(GIT_BACKUPS)) ?? []).filter((e) => !e.folder && BACKUP.test(e.name));
		shas = new Map(found.map((e) => [e.name, e.sha]));
		return found.map((e) => {
			const day = BACKUP.exec(e.name)![1]!;
			return { id: e.name, day, modifiedTime: e.modified ?? `${day}T00:00:00.000Z` };
		});
	}
	const shaOf = async (id: string) => {
		if (!shas.has(id)) await list();
		return shas.get(id);
	};
	return {
		list,
		async read(id) {
			const sha = await shaOf(id);
			const text = sha === undefined ? null : await git.read(path(id), sha);
			if (text === null) throw new Error("That backup isn't in the repository any more.");
			return text;
		},
		async create(day, text) {
			const saved = await git.put(path(backupName(day)), text, `Back up bookmarks for ${day}`, null);
			// Refused when another device made today's backup meanwhile, which does as well.
			if ('refused' in saved && !(await list()).some((b) => b.day === day)) throw new RemoteError(409, `The backup was refused${saved.refused && `: ${saved.refused}`}.`);
		},
		async remove(id) {
			const sha = await shaOf(id);
			if (sha !== undefined) await git.remove(path(id), sha, `Remove the old backup ${id}`);
		}
	};
}

/**
 * How long to wait before trying a refused write again while the file is as it was (another commit to the repository
 * was under way), and before looking again for a write the host doesn't show yet.
 */
const AGAIN_MS = [500, 1500, 3000];

/** The sync file as a store. Its Git hash guards each write, and tells whether it changed. */
export function gitStore(git: GitHost, wait: Wait = sleep): RemoteStore {
	/** The file's hash as last read: null when it wasn't there, undefined before any read. */
	let known: string | null | undefined;
	let seen: string | null = null;
	/** What this store last wrote and the hashes before and after, until the next read checks it came back as written. */
	let written: { text: string; before: string | null; after: string } | null = null;
	const look = async () => (await git.list(''))?.find((e) => e.name === GIT_FILE && !e.folder)?.sha ?? null;
	return {
		backups: gitBackups(git),
		get seen() {
			return seen;
		},
		/** '' with no file; that's never `seen`, so a sync follows. */
		stamp: async () => (await look()) ?? '',
		async read() {
			known = await look();
			for (const ms of AGAIN_MS) {
				if (!written || known !== written.before || written.before === written.after) break;
				await wait(ms);
				known = await look();
			}
			const text = known === null ? null : await git.read(GIT_FILE, known);
			if (text === null) known = null;
			// A read back that isn't what was just written holds another device's write, which this device hasn't merged.
			seen = text !== null && (written === null || text === written.text) ? known : null;
			written = null;
			return text === null ? [] : [text];
		},
		async write(text) {
			if (known === undefined) known = await look();
			const before = known;
			for (let tries = 0; ; tries++) {
				const saved = await git.put(GIT_FILE, text, 'Update bookmarks', before);
				if ('sha' in saved) {
					written = { text, before, after: saved.sha };
					known = saved.sha;
					return;
				}
				if ((await look()) !== before) throw new FileChanged();
				const ms = AGAIN_MS[tries];
				if (ms === undefined) throw new RemoteError(409, `The repository refused the change${saved.refused && `: ${saved.refused}`}.`);
				await wait(ms);
			}
		}
	};
}

/**
 * Checks that the repository is there, is private and can be changed with the token, without making a commit. Throws,
 * saying what's wrong, when it can't be used.
 */
export async function checkRepo(git: GitHost, url: string): Promise<void> {
	const repo = await git.repo();
	const name = repoName(url);
	if (!repo) throw new Error(`There's no repository ${name}, or the token can't see it. Check the address, and that the token covers this repository.`);
	if (!repo.private) throw new Error(`${name} is public, so anyone could read your bookmarks. Make it private, or use another repository.`);
	if (repo.archived) throw new Error(`${name} is archived, so it can be read but not changed. Use another repository.`);
	if (!(await git.canWrite())) throw new Error(`The token can read ${name}, but not change it. Use one that can write to the repository's files.`);
}
