import { createContext } from 'svelte';

export interface ToastAction {
	label: string;
	run: () => void;
}

export interface Toast {
	id: number;
	message: string;
	action?: ToastAction;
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

	show(message: string, action?: ToastAction): void {
		this.said = this.current = { id: ++this.#next, message, action };
	}

	/** Shows a message until it's dismissed. Its action leaves it up, so an action that can't finish can be tried again. */
	stay(message: string, action?: ToastAction): void {
		this.said = this.staying = { id: ++this.#next, message, action };
	}

	dismiss(id: number): void {
		if (this.current?.id === id) this.current = null;
		if (this.staying?.id === id) this.staying = null;
		if (this.said?.id === id) this.said = null;
	}
}

export const [getToast, setToast] = createContext<ToastState>();
