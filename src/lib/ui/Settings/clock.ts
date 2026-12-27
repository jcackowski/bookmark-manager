import { createSubscriber } from 'svelte/reactivity';

const subscribe = createSubscriber((update) => {
	const timer = setInterval(update, 30_000);
	return () => clearInterval(timer);
});

/** The time, read reactively: anything showing it is redone every 30 seconds while it's on screen. */
export const clock = {
	get now() {
		subscribe();
		return Date.now();
	}
};
