/**
 * A playwright-cli helper for the extension's e2e build (`npm run build:ext:e2e`), with the fake Drive running
 * (`node scripts/fake-drive-server.ts`). On an open manager.html or sidepanel.html page it sends the browser's Google
 * calls to the fake Drive, waits for the test hook (`window.__bm`), stores a fake sign-in and syncs once, returning
 * how the sync ended:
 *
 *   playwright-cli run-code --filename=scripts/e2e-fake-drive.js
 *
 * After that each step is one call, such as
 *   playwright-cli run-code "page => page.evaluate(() => __bm.syncNow())"
 *
 * playwright-cli evaluates the file as one function expression, so it has no imports.
 */
async (page) => {
	const FAKE_DRIVE = 'http://127.0.0.1:5216';
	await page.context().route(/^https:\/\/(www|oauth2)\.googleapis\.com\//, async (route) => {
		const u = new URL(route.request().url());
		await route.fulfill({ response: await route.fetch({ url: `${FAKE_DRIVE}${u.pathname}${u.search}` }) });
	});
	await page.waitForFunction(() => 'signInFake' in (window.__bm ?? {}));
	await page.evaluate(() => window.__bm.signInFake());
	return page.evaluate(() => window.__bm.syncNow());
}
