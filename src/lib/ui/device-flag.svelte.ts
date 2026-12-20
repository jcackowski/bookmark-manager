/** An on/off choice kept per device in localStorage, like the panes' widths (a sidebar section folded away). */
export class DeviceFlag {
	on: boolean = $state(false);
	#key: string;

	constructor(key: string) {
		this.#key = key;
		try {
			this.on = localStorage.getItem(key) === 'true';
		} catch {
			// Storage can be off (a private window): off it is.
		}
	}

	toggle(): void {
		this.on = !this.on;
		try {
			localStorage.setItem(this.#key, String(this.on));
		} catch {
			// The choice just lasts for this visit.
		}
	}
}
