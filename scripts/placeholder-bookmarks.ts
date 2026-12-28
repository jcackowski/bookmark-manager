/**
 * Fills the app open in a playwright-cli browser with made-up folders, bookmarks and tags
 * (src/lib/core/placeholder.ts), for browser checks:
 *
 *   node scripts/placeholder-bookmarks.ts [--session=name] [--count=400]
 *
 * It writes .playwright-cli/placeholder-bookmarks.json, then imports it through Settings in a second tab, which it
 * closes, so the open page stays where it is. Any build works: the web app or the extension's manager or side panel.
 * It adds to what's there, and a record changed since keeps its change. It refuses when the app is signed in to sync,
 * since the made-up bookmarks would reach every device; the fake Drive's sign-in and a WebDAV or Gitea server on localhost are fine, and --allow-sync goes ahead
 * anyway. With --file-only it only writes the file, to import some other way.
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { DEFAULT_COUNT, placeholderExport } from '../src/lib/core/placeholder.ts';
import { SIGNED_IN_KEY } from '../src/lib/core/web-sign-in.ts';

/** Where the app keeps its WebDAV and Git accounts (webdav.svelte.ts and git.svelte.ts in src/lib/ui, which Node can't load for their runes). */
const ACCOUNT_KEYS = JSON.stringify(['webdav-account', 'github-account', 'gitea-account']);

const FILE = '.playwright-cli/placeholder-bookmarks.json';

const { values } = parseArgs({
	options: { session: { type: 'string', short: 's' }, count: { type: 'string', default: String(DEFAULT_COUNT) }, 'file-only': { type: 'boolean', default: false }, 'allow-sync': { type: 'boolean', default: false } }
});
const count = Number(values.count);
if (!Number.isInteger(count) || count < 1) throw new Error('--count must be a whole number above 0.');

const data = placeholderExport(new Date().toISOString(), count);
mkdirSync('.playwright-cli', { recursive: true });
writeFileSync(FILE, `${JSON.stringify(data)}\n`);
console.log(`Wrote ${FILE}: ${data.folders.length} folders, ${data.bookmarks.length} bookmarks, ${data.tags.length} tags.`);

if (!values['file-only']) {
	// playwright-cli runs this text in its own process, so it can't use anything from this file.
	const importFile = `async (page) => {
		const at = new URL(page.url());
		if (!/^(https?|chrome-extension):$/.test(at.protocol)) throw new Error('Open the app in this browser first.');
		const signedIn = await page.evaluate(async () => {
			if (localStorage.getItem('${SIGNED_IN_KEY}') !== null) return true;
			const realServer = (account) => !!account && new URL(account.url).hostname !== 'localhost';
			if (${ACCOUNT_KEYS}.some((key) => realServer(JSON.parse(localStorage.getItem(key) ?? 'null')))) return true;
			if (location.protocol !== 'chrome-extension:') return false;
			const all = await chrome.storage.local.get(null);
			if (${ACCOUNT_KEYS}.some((key) => realServer(all[key]))) return true;
			const stored = Object.values(all);
			return stored.some((v) => v?.refreshToken && v.refreshToken !== 'fake-refresh');
		});
		if (signedIn && !${values['allow-sync']}) throw new Error('This app is signed in to sync, so the made-up bookmarks would reach every device. Use a signed-out session, or pass --allow-sync.');
		const tab = await page.context().newPage();
		try {
			await tab.goto(at.protocol + '//' + at.host + (at.protocol === 'chrome-extension:' ? '/manager.html' : '/') + '#settings');
			await tab.locator('input[type=file]').setInputFiles('${FILE}');
			const done = tab.getByText(/^Merged /);
			const failed = tab.locator('section:has(> input[type=file]) > [role=alert]');
			await done.or(failed).first().waitFor({ timeout: 120000 });
			if (!(await done.count())) throw new Error(await failed.first().innerText());
			return await done.innerText();
		} finally {
			await tab.close();
		}
	}`.replace(/\s*\n\s*/g, ' ');
	const session = values.session ? [`-s=${values.session}`] : [];
	try {
		console.log(execFileSync('playwright-cli', [...session, '--raw', 'run-code', importFile], { encoding: 'utf8', stdio: 'pipe' }).trim());
	} catch (e) {
		const { stdout, stderr, message } = e as Error & { stdout?: string; stderr?: string };
		console.error(`${stdout ?? ''}${stderr ?? ''}`.trim() || message);
		process.exitCode = 1;
	}
}
