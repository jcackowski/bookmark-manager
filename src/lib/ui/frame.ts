import { createContext } from 'svelte';

/** How the app shows its right-hand frame: the edit pane, and the choosers and Move to… panels that open in its place. */
export interface Frame {
	/** Whether what opens in it covers the window (phones, the side panel) rather than taking a place beside the list. */
	readonly fills: boolean;
}

export const [getFrame, setFrame] = createContext<Frame>();
