import type { Coordinator, RecordRef } from '#lib/core/store.ts';

/**
 * Coordination between pages of one origin through a Web Lock and a BroadcastChannel, both named `name`. Checked
 * in phase 1: an extension's pages share both, so the side panel and the manager tab take turns and hear each other.
 */
export function browserCoordinator(name: string): Coordinator {
	const channel = new BroadcastChannel(name);
	return {
		exclusive: (task) => navigator.locks.request(name, task),
		announce: (refs) => channel.postMessage(refs),
		listen(onChange) {
			const handler = (e: MessageEvent<RecordRef[]>) => onChange(e.data);
			channel.addEventListener('message', handler);
			return () => channel.removeEventListener('message', handler);
		}
	};
}

/** Pages sharing one bookmarks folder in memory, for tests: each `page()` is a coordinator for one page. */
export function memoryCoordinators() {
	const listeners = new Set<{ page: number; fn: (refs: RecordRef[]) => void }>();
	let tail: Promise<unknown> = Promise.resolve();
	let pages = 0;
	return {
		page(): Coordinator {
			const me = ++pages;
			return {
				exclusive<T>(task: () => Promise<T>): Promise<T> {
					const run = tail.then(task, task);
					tail = run.catch(() => {});
					return run;
				},
				announce(refs) {
					for (const l of listeners) if (l.page !== me) l.fn(structuredClone(refs));
				},
				listen(onChange) {
					const l = { page: me, fn: onChange };
					listeners.add(l);
					return () => listeners.delete(l);
				}
			};
		}
	};
}
