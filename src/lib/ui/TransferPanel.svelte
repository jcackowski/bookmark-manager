<script lang="ts">
	import Save from '@lucide/svelte/icons/save';
	import { exportHtml, exportJson, importHtml, mergedCounts, readExport } from '#lib/core/transfer.ts';
	import { download } from '#lib/ui/download.ts';
	import { getLibrary } from '#lib/ui/library.svelte.ts';

	/**
	 * Settings' Import and export: export (bookmarks.json, and a browser bookmark file) and import (either kind). A
	 * browser file goes into a new folder, which `onshow` opens when asked; a bookmarks.json is merged in, the newer
	 * copy of each winning.
	 */
	let { onshow }: { onshow: (folderId: string) => void } = $props();

	const lib = getLibrary();
	const id = $props.id();

	let busy = $state(false);
	let result = $state('');
	let error = $state('');
	/** The folder the last browser file went into, offered to open. */
	let imported = $state<string | null>(null);

	const today = () => new Date().toISOString().slice(0, 10);
	const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

	function exportFile(kind: 'json' | 'html') {
		if (kind === 'json') download(`bookmarks-${today()}.json`, `${JSON.stringify(exportJson(lib.library, new Date().toISOString()), null, 2)}\n`, 'application/json');
		else download(`bookmarks-${today()}.html`, exportHtml(lib.library), 'text/html');
	}

	async function importFile(e: Event & { currentTarget: HTMLInputElement }) {
		const input = e.currentTarget;
		const file = input.files?.[0];
		if (!file) return;
		busy = true;
		result = '';
		error = '';
		imported = null;
		try {
			const text = await file.text();
			if (/\.json$/i.test(file.name) || text.trimStart().startsWith('{')) {
				const { change, invalid } = readExport(text);
				const saved = await lib.apply(() => change);
				const c = mergedCounts(change, saved);
				result = [
					`Merged ${plural(c.bookmarks, 'bookmark', 'bookmarks')} and ${plural(c.folders, 'folder', 'folders')}.`,
					c.keptNewer ? `${plural(c.keptNewer, 'record was', 'records were')} kept as they are here, because the copy here is newer.` : '',
					invalid ? `${plural(invalid, 'entry', 'entries')} couldn't be read and ${invalid === 1 ? 'was' : 'were'} left out.` : ''
				]
					.filter(Boolean)
					.join(' ');
			} else {
				let rootId: string | null = null;
				let counts = { folders: 0, bookmarks: 0, alreadySaved: 0, skipped: 0 };
				await lib.apply((l, now, newId) => {
					const r = importHtml(l, text, `Imported ${today()}`, now, newId);
					rootId = r.rootId;
					counts = r.counts;
					return r.change;
				});
				const leftOut = [
					counts.alreadySaved ? `${plural(counts.alreadySaved, 'page was', 'pages were')} already saved and left out.` : '',
					counts.skipped ? `${plural(counts.skipped, "entry wasn't a web page", "entries weren't web pages")} and ${counts.skipped === 1 ? 'was' : 'were'} left out.` : ''
				];
				if (!rootId) {
					if (!counts.alreadySaved) throw new Error('No bookmarks were found in this file. Choose a bookmarks file exported from a browser (.html), or a bookmarks.json from this app.');
					result = ['Nothing new to import.', ...leftOut].filter(Boolean).join(' ');
				} else {
					result = [`Imported ${plural(counts.bookmarks, 'bookmark', 'bookmarks')} in ${plural(counts.folders + 1, 'folder', 'folders')}, under "Imported ${today()}".`, ...leftOut].filter(Boolean).join(' ');
				}
				imported = rootId;
			}
		} catch (err) {
			error = (err as Error).message;
		} finally {
			busy = false;
			input.value = '';
		}
	}
</script>

<section aria-labelledby="{id}-export">
	<h4 id="{id}-export" class="sub">Export</h4>
	<p class="hint">bookmarks.json keeps everything this app knows and can be imported here again. The .html file is the bookmarks file every browser can import.</p>
	<div class="actions">
		<button type="button" onclick={() => exportFile('json')}><Save />Download bookmarks.json</button>
		<button type="button" onclick={() => exportFile('html')}><Save />Download .html for browsers</button>
	</div>
</section>
<section aria-labelledby="{id}-import">
	<h4 id="{id}-import" class="sub">Import</h4>
	<label for="{id}-file">Choose a file</label>
	<input id="{id}-file" type="file" accept=".html,.htm,.json,text/html,application/json" onchange={importFile} disabled={busy} aria-describedby="{id}-file-hint" />
	<p id="{id}-file-hint" class="hint">A browser's bookmarks file (.html) goes into a new folder; pages you already have are left out. A bookmarks.json from this app is merged in, and for each bookmark the newer copy wins.</p>
	<p class="status" role="status">
		{#if busy}Importing…{:else if result}{result}{/if}
	</p>
	{#if imported}
		{@const folder = imported}
		<button type="button" class="show" onclick={() => onshow(folder)}>Show the imported folder</button>
	{/if}
	{#if error}<p class="error" role="alert">{error}</p>{/if}
</section>

<style>
	section + section {
		margin-top: var(--space-6);
		padding-top: var(--space-4);
		border-top: 1px solid var(--line);
	}
	.sub {
		font-size: var(--step-0);
		margin: 0 0 var(--space-1);
	}
	.hint {
		margin: 0 0 var(--space-3);
	}
	input[type='file'] {
		padding: var(--space-2);
	}
	.status {
		margin: var(--space-2) 0 0;
		color: var(--ok);
	}
	.status:empty {
		display: none;
	}
	.actions {
		display: flex;
		flex-wrap: wrap;
		gap: var(--space-2);
	}
	.show {
		margin-top: var(--space-2);
	}
</style>
