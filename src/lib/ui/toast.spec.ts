import { describe, expect, it } from 'vitest';
import { ToastState } from '#lib/ui/toast.svelte.ts';

describe('ToastState', () => {
	it('replaces a passing message with the next one', () => {
		const t = new ToastState();
		t.show('One');
		t.show('Two');
		expect(t.shown?.message).toBe('Two');
		t.dismiss(t.shown!.id);
		expect(t.shown).toBeNull();
	});

	it('shows passing messages over the one that stays, which then comes back without being said again', () => {
		const t = new ToastState();
		t.stay('Updated');
		expect(t.said?.message).toBe('Updated');
		t.show('Link copied.');
		expect(t.shown?.message).toBe('Link copied.');
		t.dismiss(t.shown!.id);
		expect(t.shown?.message).toBe('Updated');
		expect(t.said).toBeNull();
	});

	it('leaves a passing message up when one that stays arrives', () => {
		const t = new ToastState();
		t.show('Moved to Trash.', { label: 'Undo', run: () => {} });
		t.stay('Updated');
		expect(t.shown?.action?.label).toBe('Undo');
	});

	it('dismisses only the message named', () => {
		const t = new ToastState();
		t.stay('Updated');
		const staying = t.staying!.id;
		t.show('Link copied.');
		t.dismiss(staying);
		expect(t.shown?.message).toBe('Link copied.');
		t.dismiss(t.shown!.id);
		expect(t.shown).toBeNull();
	});
});
