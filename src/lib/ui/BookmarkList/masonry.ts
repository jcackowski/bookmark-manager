/** Where Masonry's cards go: each in a column, one under another, as tall as what's in it. */

/** Cards placed: for each of `ids`, in order, its column and how far down it starts. */
export interface Placement {
	columns: number;
	ids: string[];
	column: number[];
	top: number[];
	/** The bottom of the lowest card. */
	height: number;
}

/** How much lower a column may end and still take the next card, so cards that are nearly level read left to right. */
const LEVEL = 16;

/** The tallest an image shows, as a multiple of its width; a taller one is shown whole inside that. */
const TALLEST = 2;
/** The shape a tile has until its image has loaded: most preview images are near it. */
const USUAL_RATIO = 16 / 9;

/** The shape of an image's tile, as width over height, from the image's own (undefined until it's known). */
export function tileRatio(image: number | undefined): number {
	return Math.max(image || USUAL_RATIO, 1 / TALLEST);
}

/**
 * Puts each card, in order, in the column that ends highest. Cards that start the list just as they did in `before`
 * stay in their columns down to `seen`, how far down the list has been in view: as an image loads, a card someone may
 * be looking at only moves up or down, while those further on can still even the columns out.
 */
export function placeCards(cards: { id: string; height: number }[], columns: number, before: Placement | null, seen = Infinity): Placement {
	const ends = Array.from({ length: columns }, () => 0);
	const placed: Placement = { columns, ids: [], column: [], top: [], height: 0 };
	const keep = before?.columns === columns ? before.top.findLastIndex((top) => top < seen) + 1 : 0;
	let same = true;
	cards.forEach(({ id, height }, i) => {
		same &&= i < keep && before!.ids[i] === id;
		const highest = Math.min(...ends);
		const column = same ? before!.column[i]! : ends.findIndex((end) => end <= highest + LEVEL);
		placed.ids.push(id);
		placed.column.push(column);
		placed.top.push(ends[column]!);
		ends[column]! += height;
	});
	placed.height = Math.max(...ends);
	return placed;
}
