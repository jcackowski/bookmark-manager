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

/** The one short message at the bottom of the window ("Moved to Trash", with Undo). A new one replaces the last. */
export class ToastState {
	current = $state.raw<Toast | null>(null);
	#next = 0;

	show(message: string, action?: ToastAction): void {
		this.current = { id: ++this.#next, message, action };
	}

	dismiss(id?: number): void {
		if (id === undefined || this.current?.id === id) this.current = null;
	}
}

export const [getToast, setToast] = createContext<ToastState>();
