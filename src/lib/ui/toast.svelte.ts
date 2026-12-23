import { createContext } from 'svelte';

export interface ToastAction {
	label: string;
	run: () => void;
}

/** What a toast is about, which picks its icon. */
export type ToastKind = 'trash' | 'moved' | 'restored' | 'saved' | 'tag' | 'copied' | 'done' | 'info' | 'problem' | 'update';

export interface ToastMessage {
	kind: ToastKind;
	/** What happened, in a few words and without a full stop: "Moved to Trash". */
	label: string;
	/** What it happened to: a title or name, or "3 bookmarks". It's cut to one line. */
	item?: string;
	/** A sentence or two more, shown whole. */
	text?: string;
}

export interface Toast extends ToastMessage {
	id: number;
	action?: ToastAction;
}

/** A toast as one run of words, for screen readers. */
export function spoken({ label, item, text, action }: ToastMessage & { action?: ToastAction }): string {
	return [item ? `${label}: ${item}.` : `${label}.`, text, action?.label].filter(Boolean).join(' ');
}

/**
 * The one message at the bottom of the window. Passing ones ("Moved to Trash", with Undo) go after a while, and a new
 * one replaces the last. One can also stay until it's dismissed; a passing one shows in its place, then it comes back.
 */
export class ToastState {
	/** The passing message. */
	current = $state.raw<Toast | null>(null);
	/** The message that stays. */
	staying = $state.raw<Toast | null>(null);
	/** The one on screen. */
	shown = $derived(this.current ?? this.staying);
	/** The newest message, for screen readers: the staying one is said once, not each time it comes back. */
	said = $state.raw<Toast | null>(null);
	#next = 0;

	show(message: ToastMessage, action?: ToastAction): void {
		this.said = this.current = { ...message, id: ++this.#next, action };
	}

	/** Shows a message until it's dismissed. Its action leaves it up, so an action that can't finish can be tried again. */
	stay(message: ToastMessage, action?: ToastAction): void {
		this.said = this.staying = { ...message, id: ++this.#next, action };
	}

	dismiss(id: number): void {
		if (this.current?.id === id) this.current = null;
		if (this.staying?.id === id) this.staying = null;
		if (this.said?.id === id) this.said = null;
	}
}

export const [getToast, setToast] = createContext<ToastState>();
