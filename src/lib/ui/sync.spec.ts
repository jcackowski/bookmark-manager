import { describe, expect, it } from 'vitest';
import { mustSync, syncAgain, syncBadge } from '#lib/ui/sync.svelte.ts';

describe('syncing again', () => {
	it('happens when connected and not busy, including after a failed sync', () => {
		expect(syncAgain('idle')).toBe(true);
		expect(syncAgain('error')).toBe(true);
	});

	it("doesn't happen while off, connecting, syncing, or waiting for Sign in again", () => {
		for (const phase of ['off', 'connecting', 'syncing', 'expired', 'held'] as const) expect(syncAgain(phase)).toBe(false);
	});
});

describe('catching up on return', () => {
	it('checks the cloud file first when this device has nothing to send and knows what it last merged', () => {
		expect(mustSync('idle', false, 'file1@t1')).toBe(false);
	});

	it('syncs straight away with edits waiting, after a failed sync, or without a known state of the file', () => {
		expect(mustSync('idle', true, 'file1@t1')).toBe(true);
		expect(mustSync('error', false, 'file1@t1')).toBe(true);
		expect(mustSync('idle', false, null)).toBe(true);
	});
});

describe('sync badge', () => {
	it('is green once synced, blue while changes wait or go up, and pulses only while working', () => {
		expect(syncBadge('idle', false)).toEqual({ tone: 'ok', label: 'Synced', pulse: false });
		expect(syncBadge('idle', true)).toEqual({ tone: 'busy', label: 'Changes waiting', pulse: false });
		expect(syncBadge('syncing', false)).toEqual({ tone: 'busy', label: 'Syncing…', pulse: true });
		expect(syncBadge('connecting', false)).toEqual({ tone: 'busy', label: 'Connecting…', pulse: true });
	});

	it('asks for attention when the sign-in expired or a sync failed, and is grey when off', () => {
		expect(syncBadge('expired', false).tone).toBe('warn');
		expect(syncBadge('held', true)).toEqual({ tone: 'warn', label: 'Check sync', pulse: false });
		expect(syncBadge('error', true)).toEqual({ tone: 'error', label: 'Sync failed', pulse: false });
		expect(syncBadge('off', false)).toEqual({ tone: 'off', label: 'Sync off', pulse: false });
	});
});
