import { mount } from 'svelte';
import type { Platform } from '#lib/platform.ts';
import App from './App.svelte';

/** Mounts the shared app into one of the extension's pages. */
export function mountApp(platform: Platform): void {
	mount(App, { target: document.getElementById('app')!, props: { platform } });
}
