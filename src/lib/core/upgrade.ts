import { erased, FORMAT, startOrder } from '#lib/core/types.ts';

/*
 * The only code that knows what older records looked like. Each step turns a record of one format into the next,
 * filling new fields with what the record meant before. Records are upgraded as they're read (from the folder, a
 * bookmarks.json or the cloud file), before they're checked, so the rest of the app sees only the current shape.
 * An upgrade isn't an edit: `updated` stays as it was, so every device upgrades a record to the same thing.
 */

type Fields = Record<string, unknown>;
type Step = (r: Fields) => Fields;

/** Format 6: a record deleted for good keeps none of what it said (`erased`). */
const toSix: Step = (r) => (typeof r.deleted === 'string' ? erased({ ...r, format: 6, deleted: r.deleted }) : { ...r, format: 6 });

/** Format 7 changed only folders. */
const toSeven: Step = (r) => ({ ...r, format: 7 });

/** The step from each format to the next, by the format it starts from. Every format below FORMAT has one. */
export const FOLDER_STEPS: Record<number, Step> = {
	// Format 2: a sort per folder (format 1 always listed newest first) and Trash.
	1: (r) => ({ ...r, format: 2, sort: 'date-desc', trashed: null }),
	// Formats 3 to 5 changed only bookmarks (and 5 added tag records).
	2: (r) => ({ ...r, format: 3 }),
	3: (r) => ({ ...r, format: 4 }),
	4: (r) => ({ ...r, format: 5 }),
	5: toSix,
	// Format 7: an icon of its own; null is the plain folder every folder had.
	6: (r) => ({ ...r, format: 7, icon: null })
};

export const BOOKMARK_STEPS: Record<number, Step> = {
	// Format 2: a manual-sort position that keeps the newest-first order, Trash, and a preview image.
	1: (r) => ({ ...r, format: 2, order: typeof r.created === 'string' ? startOrder(r.created) : undefined, trashed: null, image: '' }),
	// Format 3: `description` is called `notes`.
	2: ({ description, ...r }) => ({ ...r, format: 3, notes: description }),
	// Format 4: the site's icon.
	3: (r) => ({ ...r, format: 4, icon: '' }),
	// Format 5: tags are marks by tag id (on or off, and when), so two devices' changes to them merge.
	4: (r) => ({ ...r, format: 5, tags: marksFrom(r.tags, r.updated) }),
	5: toSix,
	6: toSeven
};

/** A format 4 tag list (always empty in practice: there were no tags yet) as format 5 marks. */
function marksFrom(tags: unknown, updated: unknown): unknown {
	if (!Array.isArray(tags)) return tags;
	return Object.fromEntries(tags.map((t) => [t, { on: true, at: updated }]));
}

/** Settings records began at format 3. Formats 4 to 7 changed only other records. */
export const SETTINGS_STEPS: Record<number, Step> = {
	3: (r) => ({ ...r, format: 4 }),
	4: (r) => ({ ...r, format: 5 }),
	5: (r) => ({ ...r, format: 6 }),
	6: toSeven
};

/** Tag records began at format 5. */
export const TAG_STEPS: Record<number, Step> = {
	5: toSix,
	6: toSeven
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

/** A stored tag in the current format, when there are steps from its own; anything else is returned as it is, for the check to refuse. */
export function upgradeTag(value: unknown): unknown {
	return upgrade(value, TAG_STEPS);
}

/** A stored bookmark in the current format, when there are steps from its own; anything else is returned as it is, for the check to refuse. */
export function upgradeBookmark(value: unknown): unknown {
	return upgrade(value, BOOKMARK_STEPS);
}
