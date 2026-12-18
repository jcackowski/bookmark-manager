import { describe, expect, it } from 'vitest';
import { ago } from '#lib/core/time.ts';

describe('ago', () => {
	const t = Date.parse('2026-12-17T12:00:00.000Z');
	it('says how long ago in words', () => {
		expect(ago('2026-12-17T11:59:30.000Z', t)).toBe('just now');
		expect(ago('2026-12-17T11:55:00.000Z', t)).toBe('5 min ago');
		expect(ago('2026-12-17T09:00:00.000Z', t)).toBe('3 h ago');
		expect(ago('2026-12-10T12:00:00.000Z', t)).toMatch(/^on /);
		expect(ago('2026-12-17T12:00:05.000Z', t)).toBe('just now');
	});
});
