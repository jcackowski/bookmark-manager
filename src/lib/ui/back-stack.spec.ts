import { describe, expect, it, vi } from 'vitest';
import { BackStack, type BackHistory } from '#lib/ui/back-stack.ts';

/** A history that records what was asked of it; `pop` plays the popstate a real browser would send. */
function fakeHistory() {
	const calls: string[] = [];
	const history: BackHistory = {
		push: () => calls.push('push'),
		back: (steps) => calls.push(`back ${steps}`)
	};
	return { history, calls };
}

describe('back stack', () => {
	it('adds an entry for each layer that opens', () => {
		const { history, calls } = fakeHistory();
		const stack = new BackStack(history);
		stack.open(() => {});
		stack.open(() => {});
		expect(calls).toEqual(['push', 'push']);
	});

	it('closes the newest layer on Back, then the one under it', () => {
		const { history } = fakeHistory();
		const stack = new BackStack(history);
		const edit = vi.fn();
		const chooser = vi.fn();
		stack.open(edit);
		stack.open(chooser);
		stack.popped();
		expect(chooser).toHaveBeenCalledOnce();
		expect(edit).not.toHaveBeenCalled();
		stack.popped();
		expect(edit).toHaveBeenCalledOnce();
	});

	it('does nothing on Back with no layer open', () => {
		const stack = new BackStack(fakeHistory().history);
		expect(() => stack.popped()).not.toThrow();
	});

	it('takes the entry back off when a layer closes another way, without closing anything on that popstate', () => {
		const { history, calls } = fakeHistory();
		const stack = new BackStack(history);
		const edit = vi.fn();
		const closed = stack.open(edit);
		closed();
		expect(calls).toEqual(['push', 'back 1']);
		stack.popped();
		expect(edit).not.toHaveBeenCalled();
	});

	it('takes off the entries of layers opened over one that closes', () => {
		const { history, calls } = fakeHistory();
		const stack = new BackStack(history);
		const edit = vi.fn();
		const chooser = vi.fn();
		const editClosed = stack.open(edit);
		const chooserClosed = stack.open(chooser);
		editClosed();
		expect(calls.at(-1)).toBe('back 2');
		stack.popped();
		chooserClosed();
		expect(calls.at(-1)).toBe('back 2');
		expect(chooser).not.toHaveBeenCalled();
	});

	it('ignores a close after Back already closed the layer', () => {
		const { history, calls } = fakeHistory();
		const stack = new BackStack(history);
		const closed = stack.open(() => {});
		stack.popped();
		closed();
		expect(calls).toEqual(['push']);
	});
});
