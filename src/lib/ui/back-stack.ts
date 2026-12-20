import { createContext } from 'svelte';

/** The browser history, as the back stack uses it. */
export interface BackHistory {
	/** Adds an entry at the same address. */
	push(): void;
	/** Goes back this many entries. */
	back(steps: number): void;
}

interface Layer {
	close: () => void;
}

/**
 * Back closes the top layer (the edit pane, the folder chooser or the folders drawer in a one-pane window) instead
 * of leaving the app. Each layer adds a history entry as it opens; Back (`popped`, on `popstate`) closes the newest.
 * A layer closed any other way takes its entry back off, and those of any layers opened over it.
 */
export class BackStack {
	#history: BackHistory;
	#layers: Layer[] = [];
	/** Popstates still to come from taking entries back off, which close nothing. */
	#skip = 0;

	constructor(history: BackHistory) {
		this.#history = history;
	}

	/**
	 * A layer opened; `close` closes it when Back is pressed. Returns the function to call when it closes any other way
	 * (it does nothing once Back has closed it).
	 */
	open(close: () => void): () => void {
		const layer = { close };
		this.#layers.push(layer);
		this.#history.push();
		return () => this.#closed(layer);
	}

	/** Back was pressed, or an entry was taken back off. */
	popped() {
		if (this.#skip > 0) {
			this.#skip--;
			return;
		}
		this.#layers.pop()?.close();
	}

	#closed(layer: Layer) {
		const i = this.#layers.indexOf(layer);
		if (i < 0) return;
		const steps = this.#layers.length - i;
		this.#layers.length = i;
		this.#skip++;
		this.#history.back(steps);
	}
}

export const [getBackStack, setBackStack] = createContext<BackStack>();
