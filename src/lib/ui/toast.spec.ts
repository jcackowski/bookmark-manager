import { describe, expect, it } from 'vitest';
import { spoken, ToastState } from '#lib/ui/toast.svelte.ts';

describe('ToastState', () => {
	it('replaces a passing message with the next one', () => {
		const t = new ToastState();
		t.show({ kind: 'info', label: 'One' });
		t.show({ kind: 'info', label: 'Two' });
		expect(t.shown?.label).toBe('Two');
		t.dismiss(t.shown!.id);
		expect(t.shown).toBeNull();
	});

	it('shows passing messages over the one that stays, which then comes back without being said again', () => {
		const t = new ToastState();
		t.stay({ kind: 'info', label: 'Updated' });
		expect(t.said?.label).toBe('Updated');
		t.show({ kind: 'info', label: 'Link copied' });
		expect(t.shown?.label).toBe('Link copied');
		t.dismiss(t.shown!.id);
		expect(t.shown?.label).toBe('Updated');
		expect(t.said).toBeNull();
	});

	it('leaves a passing message up when one that stays arrives', () => {
		const t = new ToastState();
		t.show({ kind: 'info', label: 'Moved to Trash' }, { label: 'Undo', run: () => {} });
		t.stay({ kind: 'info', label: 'Updated' });
		expect(t.shown?.action?.label).toBe('Undo');
	});

	it('dismisses only the message named', () => {
		const t = new ToastState();
		t.stay({ kind: 'info', label: 'Updated' });
		const staying = t.staying!.id;
		t.show({ kind: 'info', label: 'Link copied' });
		t.dismiss(staying);
		expect(t.shown?.label).toBe('Link copied');
		t.dismiss(t.shown!.id);
		expect(t.shown).toBeNull();
	});
});

describe('spoken', () => {
	it('says what happened, to what, and the action', () => {
		expect(spoken({ kind: 'trash', label: 'Moved to Trash', item: 'A page', action: { label: 'Undo', run: () => {} } })).toBe('Moved to Trash: A page. Undo');
		expect(spoken({ kind: 'copied', label: 'Link copied' })).toBe('Link copied.');
		expect(spoken({ kind: 'problem', label: 'Change not saved', text: 'That folder no longer exists.' })).toBe('Change not saved. That folder no longer exists.');
	});
});
