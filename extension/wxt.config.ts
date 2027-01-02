import { fileURLToPath } from 'node:url';
import { defineConfig } from 'wxt';
import pkg from '../package.json' with { type: 'json' };

/**
 * The browser extension, built from this folder with the shared code in ../src/lib (imported as #lib/...).
 * Chrome and Edge for now; Firefox is a target to keep the code ready for, not yet built or tested.
 */
export default defineConfig({
	modules: ['@wxt-dev/module-svelte'],
	svelte: {
		vite: {
			// Runes mode for this project's components, as in the web app.
			compilerOptions: {
				runes: ({ filename }: { filename?: string }) => (filename?.split(/[/\\]/).includes('node_modules') ? undefined : true)
			}
		}
	},
	hooks: {
		// The script that puts the chosen theme on the page before it paints: the web app's own file, copied as it is,
		// since a bundled script would run after the first paint.
		'build:publicAssets': (_, files) => {
			files.push({ absoluteSrc: fileURLToPath(new URL('../static/theme-init.js', import.meta.url)), relativeDest: 'theme-init.js' });
		}
	},
	// Explicit imports only, so shared code reads the same in both builds.
	imports: false,
	targetBrowsers: ['chrome', 'edge', 'firefox'],
	dev: { server: { port: 5214 } },
	// The dev server doesn't open a browser of its own: load .output/chrome-mv3-dev unpacked in your own Chrome,
	// and it reloads itself as files change while `npm run dev:ext` runs.
	webExt: { disabled: true },
	manifest: {
		name: 'Velella Bookmarks',
		short_name: 'Velella',
		version: pkg.version,
		description: 'Your bookmarks, in folders, kept on your own device.',
		// A fixed public key keeps the extension's ID the same wherever it's loaded unpacked, and with it the
		// https://<id>.chromiumapp.org/ address that cloud sign-in returns to. The ID is ghdoefnjjcmdgpcmijfnbodhgobfflla.
		key: 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEA3RE2XFnzKuTgcrYVZozkzMsZwwl6wKjXuLY0VMnu5njbwYbsQD1psUCdpzROMtKEEZRqPGI8mZ7giGPFkHb032XN9mgUBF3ZwIxCQ2RKnLTV2DKxtoX/Fk9OTmxWUdu0ROKmXgWxbb2e69SdOt/PafGIP3k972DoHMfE746WWyeyfvM8vv0oc/RZz6w7RGHsMUwC5ixTBlj9EvIUqPROj2xbQYSBIN8DhnUHOWhf43wocJxsOQcBsV1MdJgGX2Lz9USr9+LFAip4t76Xs+1986NLhd2w/kdfcU8OcJmDuWlEk+9s1siH28QEGBa8IhmF8yJgUU0dEDGAEKPWaResXQIDAQAB',
		// tabs: the address and title of the page in view, for quick save. contextMenus: Save page and Save link.
		// identity: the browser's Google sign-in window for sync. scripting and activeTab: reading a page's preview
		// image when it's saved from the right-click menu or the shortcut (neither shows an install warning).
		permissions: ['sidePanel', 'storage', 'tabs', 'contextMenus', 'identity', 'scripting', 'activeTab'],
		// Google's token endpoint and the Drive API, called from extension pages for sync.
		host_permissions: ['https://oauth2.googleapis.com/*', 'https://www.googleapis.com/*'],
		// Asked for once, from a button: reading pages on every site, to find preview images for the side panel's saves
		// and for bookmarks saved before (see extension/page-image.ts).
		optional_host_permissions: ['https://*/*', 'http://*/*'],
		// The web app's icon as PNGs, since extension icons can't be SVG: static/icon.svg, and static/favicon.svg at 16px.
		icons: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' },
		action: {
			default_title: 'Open Velella',
			default_icon: { 16: 'icons/16.png', 32: 'icons/32.png', 48: 'icons/48.png', 128: 'icons/128.png' }
		},
		commands: {
			'save-page': {
				suggested_key: { default: 'Alt+Shift+S' },
				description: 'Save the current page to a folder you choose, or open the manager on a page that can’t be saved'
			},
			'open-library': {
				suggested_key: { default: 'Alt+Shift+L' },
				description: 'Open the library in the side panel'
			}
		}
	}
});
