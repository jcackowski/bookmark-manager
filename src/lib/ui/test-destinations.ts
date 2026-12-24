import type { BackupInfo } from '#lib/core/backup.ts';
import { FileChanged, RemoteError } from '#lib/core/remote-error.ts';
import type { KeyValue } from '#lib/core/web-sign-in.ts';
import type { SyncConnector } from '#lib/platform.ts';

/**
 * Two stand-in sync destinations for browser tests of choosing and switching between services, kept in this
 * browser's own storage. Only test builds offer them, and only while `test-destinations` is set in localStorage.
 */
export const TEST_FLAG = 'test-destinations';

/** What one stand-in holds, under `test-cloud:<id>`. */
export interface TestCloud {
	signedIn: boolean;
	file: string | null;
	/** Goes up with every write, as an ETag changes. */
	version: number;
	backups: Record<string, string>;
	/** Answer this many of the next calls as if the sign-in were refused. */
	refuse?: number;
	/** Renewing the sign-in works; when false, a refused sign-in stays refused. */
	renewable?: boolean;
}

export const testCloudKey = (id: string) => `test-cloud:${id}`;

export function testDestination(id: string, service: string, storage: KeyValue): SyncConnector {
	const load = (): TestCloud => JSON.parse(storage.getItem(testCloudKey(id)) ?? 'null') ?? { signedIn: false, file: null, version: 0, backups: {} };
	const save = (change: Partial<TestCloud>) => storage.setItem(testCloudKey(id), JSON.stringify({ ...load(), ...change }));
	/** The cloud's contents, as a call to it: refused when signed out or told to refuse. */
	const call = (): TestCloud => {
		const cloud = load();
		if (cloud.refuse) save({ refuse: cloud.refuse - 1 });
		if (cloud.refuse || !cloud.signedIn) throw new RemoteError(401, `${service} answered 401`);
		return cloud;
	};
	return {
		service,
		id,
		places: { home: `your ${service}`, file: `a "Bookmarks" folder in your ${service}`, backups: `the "Daily" folder in your ${service}` },
		connected: async () => load().signedIn,
		connect: async () => save({ signedIn: true, refuse: 0 }),
		disconnect: async () => save({ signedIn: false }),
		renew: async () => {
			if (load().renewable !== false) save({ refuse: 0 });
		},
		remote: () => {
			let read: number | null = null;
			return {
				get seen() {
					return read === null ? null : String(read);
				},
				stamp: async () => String(call().version),
				async read() {
					const cloud = call();
					read = cloud.version;
					return cloud.file === null ? [] : [cloud.file];
				},
				async write(text) {
					const cloud = call();
					if (cloud.version !== read) throw new FileChanged();
					save({ file: text, version: cloud.version + 1 });
				},
				backups: {
					list: async () => Object.keys(call().backups).map((day): BackupInfo => ({ id: day, day, modifiedTime: `${day}T00:00:00.000Z` })),
					read: async (day) => call().backups[day] ?? '',
					create: async (day, text) => save({ backups: { ...call().backups, [day]: text } }),
					async remove(day) {
						const { [day]: _, ...rest } = call().backups;
						save({ backups: rest });
					}
				}
			};
		}
	};
}

/** The stand-ins this browser asks for: both, or none. */
export function testDestinations(storage: KeyValue): SyncConnector[] {
	if (storage.getItem(TEST_FLAG) === null) return [];
	return [testDestination('test-a', 'Test cloud A', storage), testDestination('test-b', 'Test cloud B', storage)];
}
