import { mount } from 'svelte';
import App from './App.svelte';

/** Mounts the shared app into one of the extension's pages. */
export function mountApp(): void {
	mount(App, { target: document.getElementById('app')! });
}
