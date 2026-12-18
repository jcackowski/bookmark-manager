import type { Attachment } from 'svelte/attachments';
import type { Anchor } from '#lib/ui/place.ts';

const LONG_PRESS_MS = 500;
/** How far a finger can drift before a press counts as a scroll instead. */
const SLOP_PX = 10;

/**
 * Opens an element's menu the ways other than its "…" button: right-click, the keyboard's menu key or Shift+F10 (at
 * the element), and a long press on touch (iOS fires no contextmenu for it; Android does, and the menu ignores the
 * second open). A long press also swallows the tap that follows, so it doesn't open or select the row.
 */
export function menuTrigger(open: (at: Anchor, keyboard: boolean, el: HTMLElement) => void): Attachment<HTMLElement> {
	return (el) => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		let start = { x: 0, y: 0 };

		const cancel = () => clearTimeout(timer);
		const swallowClick = (e: Event) => {
			e.preventDefault();
			e.stopPropagation();
		};

		const oncontextmenu = (e: MouseEvent) => {
			e.preventDefault();
			open({ kind: 'point', x: e.clientX, y: e.clientY }, false, el);
		};
		const onkeydown = (e: KeyboardEvent) => {
			if (e.key !== 'ContextMenu' && !(e.shiftKey && e.key === 'F10')) return;
			e.preventDefault();
			e.stopPropagation();
			open({ kind: 'below', rect: el.getBoundingClientRect() }, true, el);
		};
		const onpointerdown = (e: PointerEvent) => {
			if (e.pointerType !== 'touch' || (e.target as HTMLElement).closest('[data-menu-button]')) return;
			start = { x: e.clientX, y: e.clientY };
			cancel();
			timer = setTimeout(() => {
				el.addEventListener('click', swallowClick, { capture: true, once: true });
				// The click comes from this press's lift, if at all (not when the finger lifts off the row), so drop the
				// swallow when the next press starts, before that press's own tap can reach it.
				const drop = () => el.removeEventListener('click', swallowClick, { capture: true });
				window.addEventListener('pointerdown', drop, { capture: true, once: true });
				open({ kind: 'point', x: start.x, y: start.y }, false, el);
			}, LONG_PRESS_MS);
		};
		const onpointermove = (e: PointerEvent) => {
			if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > SLOP_PX) cancel();
		};

		el.addEventListener('contextmenu', oncontextmenu);
		el.addEventListener('keydown', onkeydown);
		el.addEventListener('pointerdown', onpointerdown);
		el.addEventListener('pointermove', onpointermove);
		el.addEventListener('pointerup', cancel);
		el.addEventListener('pointercancel', cancel);
		return () => {
			cancel();
			el.removeEventListener('contextmenu', oncontextmenu);
			el.removeEventListener('keydown', onkeydown);
			el.removeEventListener('pointerdown', onpointerdown);
			el.removeEventListener('pointermove', onpointermove);
			el.removeEventListener('pointerup', cancel);
			el.removeEventListener('pointercancel', cancel);
		};
	};
}
