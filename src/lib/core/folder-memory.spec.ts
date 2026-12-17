import { describe, expect, it } from 'vitest';
import { readJson, readText, segments, serial, walk, writeJson } from '#lib/core/folder.ts';
import { memoryFolder } from '#lib/core/folder-memory.ts';

describe('segments', () => {
	it('splits a relative path', () => {
		expect(segments('')).toEqual([]);
		expect(segments('a/b.json')).toEqual(['a', 'b.json']);
	});

	it('refuses paths that could reach outside the folder', () => {
		for (const bad of ['/a', 'a//b', 'a/', './a', 'a/../b', 'a\\b']) expect(() => segments(bad)).toThrow(/Invalid path/);
	});
});

describe('memoryFolder', () => {
	it('reads back what was written, and null for a missing file', async () => {
		const f = memoryFolder();
		await f.write('a/b.txt', 'hi');
		expect(await readText(f, 'a/b.txt')).toBe('hi');
		expect(await f.read('nope.txt')).toBeNull();
		expect(await f.size('a/b.txt')).toBe(2);
	});

	it('appends, creating the file if needed', async () => {
		const f = memoryFolder();
		await f.append('log.txt', 'a');
		await f.append('log.txt', 'b');
		expect(await readText(f, 'log.txt')).toBe('ab');
	});

	it('lists entries and walks every file', async () => {
		const f = memoryFolder({ 'x.json': '{}', 'd/y.json': '{}', 'd/e/z.json': '{}' });
		await f.makeDir('empty');
		expect((await f.list('')).map((e) => `${e.kind}:${e.name}`).sort()).toEqual(['directory:d', 'directory:empty', 'file:x.json']);
		expect((await walk(f, '')).sort()).toEqual(['d/e/z.json', 'd/y.json', 'x.json']);
	});

	it('removes a folder only when asked to recurse', async () => {
		const f = memoryFolder({ 'd/y.json': '{}' });
		await expect(f.remove('d')).rejects.toThrow(/not empty/);
		await f.remove('d', { recursive: true });
		expect(await f.list('')).toEqual([]);
	});

	it('round-trips JSON, and reads null for a missing file', async () => {
		const f = memoryFolder();
		await writeJson(f, 'probe.json', { visits: 2 });
		expect(await readJson(f, 'probe.json')).toEqual({ visits: 2 });
		expect(await readJson(f, 'missing.json')).toBeNull();
	});
});

describe('serial', () => {
	it('runs tasks one at a time in order, even after one fails', async () => {
		const run = serial();
		const order: string[] = [];
		const slow = run(async () => {
			await new Promise((r) => setTimeout(r, 10));
			order.push('a');
		});
		const failing = run(async () => {
			order.push('b');
			throw new Error('boom');
		});
		const last = run(async () => order.push('c'));
		await Promise.allSettled([slow, failing, last]);
		expect(order).toEqual(['a', 'b', 'c']);
		await expect(failing).rejects.toThrow('boom');
	});
});
