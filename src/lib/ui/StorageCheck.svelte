<script lang="ts">
	import { onMount } from 'svelte';
	import { readJson, writeJson } from '#lib/core/folder.ts';
	import { handleFolder } from '#lib/core/folder-fsa.ts';
	import { getPlatform } from '#lib/platform.ts';

	/**
	 * Phase 1 experiments, shown in both builds: whether this build's browser storage works and whether the other
	 * build has written to the same storage, and whether this page can use a folder the person picks.
	 */
	interface Probe {
		visits: number;
		lastOpenedBy: string;
	}

	type PickerWindow = Window & { showDirectoryPicker?: (opts: { mode: 'readwrite' }) => Promise<FileSystemDirectoryHandle> };

	const platform = getPlatform();

	let storage = $state<{ ok: true; visits: number; before: string | null } | { ok: false; error: string } | null>(null);
	let picker = $state<{ ok: boolean; text: string } | null>(null);

	const describe = (e: unknown) => (e instanceof Error ? `${e.name}: ${e.message}` : String(e));

	onMount(async () => {
		try {
			const folder = await platform.folder();
			const old = (await readJson(folder, 'probe.json')) as Probe | null;
			const visits = (old?.visits ?? 0) + 1;
			await writeJson(folder, 'probe.json', { visits, lastOpenedBy: platform.kind } satisfies Probe);
			storage = { ok: true, visits, before: old?.lastOpenedBy ?? null };
		} catch (e) {
			storage = { ok: false, error: describe(e) };
		}
	});

	async function tryPicker() {
		const pick = (window as PickerWindow).showDirectoryPicker;
		if (!pick) {
			picker = { ok: false, text: 'This page has no folder picker (showDirectoryPicker is missing).' };
			return;
		}
		try {
			const handle = await pick({ mode: 'readwrite' });
			const folder = handleFolder(handle);
			await folder.write('bookmark-manager-probe.txt', `Written by the ${platform.kind} build.\n`);
			const back = await folder.size('bookmark-manager-probe.txt');
			picker = { ok: true, text: `Wrote and read back bookmark-manager-probe.txt (${back} bytes) in "${handle.name}".` };
		} catch (e) {
			picker =
				e instanceof DOMException && e.name === 'AbortError'
					? { ok: false, text: 'No folder was chosen.' }
					: { ok: false, text: describe(e) };
		}
	}
</script>

<section aria-labelledby="storage-check">
	<h2 id="storage-check">Storage check</h2>
	<p role="status">
		{#if storage === null}
			Checking browser storage…
		{:else if storage.ok}
			Browser storage works. This copy has been opened {storage.visits}
			{storage.visits === 1 ? 'time' : 'times'}{#if storage.before}, last by the {storage.before} build{/if}.
		{:else}
			<span class="bad">Browser storage failed: {storage.error}</span>
		{/if}
	</p>
	<button type="button" onclick={tryPicker}>Try choosing a folder</button>
	<p role="status" class={[picker && (picker.ok ? 'good' : 'bad')]}>{picker?.text ?? ''}</p>
</section>

<style>
	h2 {
		font-size: 1.125rem;
		margin: 0 0 var(--space-2);
	}
	.good {
		color: var(--ok);
	}
	.bad {
		color: var(--danger);
	}
</style>
