import { describe, expect, it } from 'vitest';
import { AXIS_LOCK_PX, COMMIT_FRACTION, FLICK_SPEED, lockAxis, swipeCommits, swipeDistance } from '#lib/ui/swipe.ts';

describe('axis lock', () => {
	it('waits until the finger has moved far enough', () => {
		expect(lockAxis(AXIS_LOCK_PX - 1, 0)).toBeNull();
		expect(lockAxis(5, 5)).toBeNull();
	});

	it('calls mostly sideways movement a swipe and mostly vertical a scroll', () => {
		expect(lockAxis(12, 4)).toBe('swipe');
		expect(lockAxis(-12, 4)).toBe('swipe');
		expect(lockAxis(4, 12)).toBe('scroll');
		expect(lockAxis(4, -12)).toBe('scroll');
	});

	it('leaves an exact diagonal to scrolling', () => {
		expect(lockAxis(10, 10)).toBe('scroll');
	});
});

describe('swipe distance', () => {
	it('counts movement in the direction as it is', () => {
		expect(swipeDistance(80, 'right')).toBe(80);
		expect(swipeDistance(-80, 'left')).toBe(80);
	});

	it('damps movement the other way, so it gives less and less', () => {
		const a = swipeDistance(-25, 'right');
		const b = swipeDistance(-100, 'right');
		expect(a).toBeLessThan(0);
		expect(Math.abs(a)).toBeLessThan(25);
		expect(Math.abs(b)).toBeLessThan(100);
		expect(Math.abs(b) - Math.abs(a)).toBeLessThan(75);
		expect(swipeDistance(25, 'left')).toBe(a);
	});
});

describe('whether a swipe goes through', () => {
	const width = 400;

	it('goes through past the commit fraction, however slow', () => {
		expect(swipeCommits(width * COMMIT_FRACTION, width, 0)).toBe(true);
		expect(swipeCommits(width * COMMIT_FRACTION - 1, width, 0)).toBe(false);
	});

	it('goes through on a flick, however short', () => {
		expect(swipeCommits(30, width, FLICK_SPEED)).toBe(true);
		expect(swipeCommits(30, width, FLICK_SPEED - 0.01)).toBe(false);
	});

	it('is called off by a flick back, however far it had gone', () => {
		expect(swipeCommits(width, width, -FLICK_SPEED)).toBe(false);
		expect(swipeCommits(width, width, -FLICK_SPEED / 2)).toBe(true);
	});

	it('never goes through when pulled the other way, even fast', () => {
		expect(swipeCommits(-10, width, 1)).toBe(false);
		expect(swipeCommits(0, width, 1)).toBe(false);
	});
});
