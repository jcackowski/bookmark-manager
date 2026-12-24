/** What the choice between sync destinations needs to know of each. */
export interface Destination {
	readonly id: string;
	/** Whether a sign-in is stored. */
	connected(): Promise<boolean>;
}

/**
 * The destination this device syncs with: the one it chose (`chosen`, an id) while that's still signed in, else the
 * first that is, else none.
 */
export async function connectedDestination<D extends Destination>(list: readonly D[], chosen: string | null): Promise<D | null> {
	for (const d of [...list].sort((a, b) => Number(b.id === chosen) - Number(a.id === chosen))) {
		if (await d.connected()) return d;
	}
	return null;
}
