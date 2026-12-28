import { defineConfig } from 'vitest/config';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';

/** Dev server port. `npm run start` previews the static build on 5212. */
const DEV_PORT = 5210;

export default defineConfig({
	server: {
		host: '127.0.0.1',
		port: DEV_PORT,
		strictPort: true,
		// `npm run dev:signin` (port 5218, the local address the Google client allows) reaches the token swap through
		// this: `npm run dev:api` serves the Worker on 5219. Under plain `npm run dev` nothing calls /api.
		proxy: { '/api': 'http://127.0.0.1:5219' }
	},
	plugins: [
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) => (filename.split(/[/\\]/).includes('node_modules') ? undefined : true)
			},
			// A single-page app whose shell is index.html, so a static host serves it at /. Nothing is prerendered.
			adapter: adapter({ fallback: 'index.html' }),
			// Scripts only from this site. Data from this site (including the token-swap function), Google Drive, GitHub
			// and the person's own sync server, which can be at any https address.
			csp: {
				mode: 'hash',
				directives: {
					'default-src': ['self'],
					'script-src': ['self'],
					// Components may set inline style attributes; styles can't send data anywhere.
					'style-src': ['self', 'unsafe-inline'],
					// Bookmarks' preview images load from their own sites (https only: the app is served over https).
					'img-src': ['self', 'data:', 'https:'],
					'font-src': ['self'],
					'connect-src': ['self', 'https:'],
					'manifest-src': ['self'],
					'worker-src': ['self'],
					'object-src': ['none'],
					'base-uri': ['self'],
					'form-action': ['none']
				}
			}
		})
	],
	test: {
		expect: { requireAssertions: true },
		projects: [
			{
				extends: './vite.config.ts',
				test: {
					name: 'unit',
					environment: 'node',
					include: ['src/**/*.{test,spec}.{js,ts}', 'extension/**/*.{test,spec}.{js,ts}'],
					exclude: ['**/node_modules/**', 'extension/.output/**', 'extension/.wxt/**']
				}
			}
		]
	}
});
