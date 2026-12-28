/**
 * Takes the README's screenshots (.github/readme/), in light and dark. With `npm run start` serving the current build
 * and .playwright-cli/readme-sample.json written by scripts/readme-sample.ts, open any page in playwright-cli, then:
 *
 *   playwright-cli run-code --filename=scripts/readme-screenshots.js
 */
async (page) => {
	const browser = page.context().browser(), out = [];
	const shoot = async (name, options, steps) => {
		const ctx = await browser.newContext({ deviceScaleFactor: 2, ...options });
		const p = await ctx.newPage();
		try {
			await p.goto('http://127.0.0.1:5212/#settings');
			await p.locator('input[type=file]').setInputFiles('.playwright-cli/readme-sample.json');
			await p.getByText(/^Merged /).first().waitFor({ timeout: 15000 });
			await p.goto('http://127.0.0.1:5212/'); await p.reload();
			await steps(p, async (n) => { await p.waitForTimeout(1500); await p.screenshot({ path: `.github/readme/${n}-${options.colorScheme}.png` }); out.push(n + options.colorScheme); });
		} catch (e) { out.push(`${name}: ${e.message.slice(0, 500)}`); await p.screenshot({ path: `.playwright-cli/${name}-fail.png` }); }
		finally { await ctx.close(); }
	};
	const phone = { viewport: { width: 390, height: 760 }, isMobile: true, hasTouch: true };
	await Promise.all(['light', 'dark'].flatMap((colorScheme) => [
		shoot('desktop' + colorScheme, { colorScheme, viewport: { width: 1280, height: 720 } }, async (p, snap) => {
			await p.getByRole('treeitem', { name: /^Design/ }).dblclick();
			await p.getByText('Relearn CSS layout: Every Layout').first().click({ button: 'right' });
			await p.getByRole('menuitem', { name: /^Edit/ }).first().click();
			await p.mouse.move(1100, 650);
			await snap('desktop');
		}),
		shoot('layout' + colorScheme, { colorScheme, viewport: { width: 1280, height: 720 } }, async (p, snap) => {
			await p.evaluate(() => localStorage.setItem('bookmark-display', JSON.stringify({ layout: 'masonry', notes: false, tags: true, columns: 4 })));
			await p.reload();
			await p.getByText('Laws of UX').first().waitFor();
			await p.waitForLoadState('networkidle');
			await snap('desktop-masonry');
		}),
		shoot('phone' + colorScheme, { colorScheme, ...phone }, async (p, snap) => {
			await snap('phone-list');
			await p.getByRole('button', { name: /folders/i }).first().click();
			await snap('phone-folders');
			await p.getByRole('treeitem', { name: /^Design/ }).click({ button: 'right' });
			await p.waitForTimeout(400);
			out.push((await p.getByRole('menuitem').allInnerTexts()).join(' / '));
			await p.getByRole('menuitem', { name: /icon/i }).first().click();
			await snap('phone-icons');
		})
	]));
	return out;
}
