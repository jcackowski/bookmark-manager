import { describe, expect, it } from 'vitest';
import { connectedDestination } from '#lib/core/destinations.ts';

const at = (id: string, connected: boolean) => ({ id, connected: async () => connected });

describe('the destination a device syncs with', () => {
	it('is the chosen one while it is signed in', async () => {
		expect((await connectedDestination([at('a', true), at('b', true)], 'b'))?.id).toBe('b');
	});

	it('is the one signed in when none was chosen, or the chosen one is signed out or gone', async () => {
		const list = [at('a', false), at('b', true)];
		for (const chosen of [null, 'a', 'gone']) expect((await connectedDestination(list, chosen))?.id).toBe('b');
	});

	it('is none when none is signed in', async () => {
		expect(await connectedDestination([at('a', false)], 'a')).toBeNull();
		expect(await connectedDestination([], null)).toBeNull();
	});
});
