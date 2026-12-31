/** How many layers are holding the window still. */
let holding = 0;

/**
 * Stops the window scrolling while a layer covers it, so the page under it stays put. If the scrollbar's room goes too,
 * padding takes its place, so nothing under the layer moves. Returns the function that lets go; layers can be over one
 * another, and the window scrolls again once all of them have.
 */
export function lockScroll(): () => void {
	const root = document.documentElement;
	if (holding++ === 0) {
		const before = root.clientWidth;
		root.style.overflow = 'hidden';
		const bar = root.clientWidth - before;
		if (bar > 0) root.style.paddingRight = `${bar}px`;
	}
	let held = true;
	return () => {
		if (!held) return;
		held = false;
		if (--holding > 0) return;
		root.style.overflow = '';
		root.style.paddingRight = '';
	};
}
