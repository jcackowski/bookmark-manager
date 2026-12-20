import { FORMAT, startOrder } from '#lib/core/types.ts';

/*
 * The only code that knows what older records looked like. Each step turns a record of one format into the next,
 * filling new fields with what the record meant before. Records are upgraded as they're read (from the folder, a
 * bookmarks.json or the cloud file), before they're checked, so the rest of the app sees only the current shape.
 * An upgrade isn't an edit: `updated` stays as it was, so every device upgrades a record to the same thing.
 */

type Fields = Record<string, unknown>;
type Step = (r: Fields) => Fields;

/** The step from each format to the next, by the format it starts from. Every format below FORMAT has one. */
export const FOLDER_STEPS: Record<number, Step> = {
	// Format 2: a sort per folder (format 1 always listed newest first) and Trash.
	1: (r) => ({ ...r, format: 2, sort: 'date-desc', trashed: null }),
	// Formats 3 and 4 changed only bookmarks.
	2: (r) => ({ ...r, format: 3 }),
	3: (r) => ({ ...r, format: 4 })
};

export const BOOKMARK_STEPS: Record<number, Step> = {
	// Format 2: a manual-sort position that keeps the newest-first order, Trash, and a preview image.
	1: (r) => ({ ...r, format: 2, order: typeof r.created === 'string' ? startOrder(r.created) : undefined, trashed: null, image: '' }),
	// Format 3: `description` is called `notes`.
	2: ({ description, ...r }) => ({ ...r, format: 3, notes: description }),
	// Format 4: the site's icon.
	3: (r) => ({ ...r, format: 4, icon: '' })
};

/** Settings records began at format 3. Format 4 changed only bookmarks. */
export const SETTINGS_STEPS: Record<number, Step> = {
	3: (r) => ({ ...r, format: 4 })
};

function upgrade(value: unknown, steps: Record<number, Step>): unknown {
	if (!value || typeof value !== 'object' || Array.isArray(value)) return value;
	let r = value as Fields;
	while (typeof r.format === 'number' && r.format < FORMAT) {
		const step = steps[r.format];
		if (!step) break;
		r = step(r);
	}
	return r;
}

/** A stored folder in the current format, when there are steps from its own; anything else is returned as it is, for the check to refuse. */
export function upgradeFolder(value: unknown): unknown {
	return upgrade(value, FOLDER_STEPS);
}

/** A stored settings record in the current format, when there are steps from its own; anything else is returned as it is, for the check to refuse. */
export function upgradeSettings(value: unknown): unknown {
	return upgrade(value, SETTINGS_STEPS);
}

/** A stored bookmark in the current format, when there are steps from its own; anything else is returned as it is, for the check to refuse. */
export function upgradeBookmark(value: unknown): unknown {
	return upgrade(value, BOOKMARK_STEPS);
}
