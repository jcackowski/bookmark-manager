/**
 * Takes the README's side panel screenshots (.github/readme/), in light and dark. Needs the built extension open in a
 * playwright-cli session at two device pixels per pixel, with no bookmarks of its own, and
 * .playwright-cli/readme-sample.json written by scripts/readme-sample.ts:
 *
 *   playwright-cli run-code --filename=scripts/readme-side-panel.js
 *
 * The panel is opened as a page, so the tab it reads as the one in view is a stand-in.
 */
async (page) => {
	const root = 'chrome-extension://ghdoefnjjcmdgpcmijfnbodhgobfflla';
	const inView = { id: 1, active: true, url: 'https://every-layout.dev/', title: 'Relearn CSS layout: Every Layout', favIconUrl: 'https://every-layout.dev/images/favicon.png' };
	await page.setViewportSize({ width: 390, height: 760 });
	await page.goto(`${root}/manager.html#settings`);
	await page.locator('input[type=file]').setInputFiles('.playwright-cli/readme-sample.json');
	await page.getByText(/^Merged /).first().waitFor({ timeout: 15000 });

	const panel = await page.context().newPage();
	try {
		await panel.addInitScript((tab) => { chrome.tabs.query = async () => [tab]; }, inView);
		await panel.setViewportSize({ width: 390, height: 760 });
		for (const colorScheme of ['light', 'dark']) {
			await panel.emulateMedia({ colorScheme });
			await panel.goto(`${root}/sidepanel.html`);
			await panel.getByText('Already saved in').first().waitFor();
			await panel.waitForTimeout(1500);
			await panel.screenshot({ path: `.github/readme/panel-save-${colorScheme}.png` });
			await panel.getByRole('tab', { name: 'Library' }).click();
			await panel.waitForTimeout(1500);
			await panel.screenshot({ path: `.github/readme/panel-library-${colorScheme}.png` });
		}
	} catch (e) {
		await panel.screenshot({ path: '.playwright-cli/readme-images/panel-fail.png' });
		return e.message.slice(0, 500);
	} finally { await panel.close(); }
	return 'done';
}
