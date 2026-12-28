import type { KeyValue } from '#lib/core/web-sign-in.ts';

/** Where a build keeps the account of a sync service on the device: its address, and the password or token. */
export interface AccountStore<Account> {
	load(): Promise<Account | null>;
	save(account: Account): Promise<void>;
	clear(): Promise<void>;
}

/** An account under `key` in `localStorage`, for the web app. */
export function localAccount<Account>(key: string, storage: KeyValue): AccountStore<Account> {
	return {
		load: async () => JSON.parse(storage.getItem(key) ?? 'null') as Account | null,
		save: async (account) => storage.setItem(key, JSON.stringify(account)),
		clear: async () => storage.removeItem(key)
	};
}
