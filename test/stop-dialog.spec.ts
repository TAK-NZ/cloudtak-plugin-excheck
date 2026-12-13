import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import StopDialog from '../lib/StopDialog.vue';
import type ExCheckRelay from '../lib/relay.ts';
let wrapper: VueWrapper | undefined;
afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.body.innerHTML = '';
});
async function mountDialog(relay: Partial<Record<'channels' | 'stop', ReturnType<typeof vi.fn>>>) {
    wrapper = mount(StopDialog, { props: { relay: relay as unknown as ExCheckRelay, checklist: 'c1', name: 'Waimakariri cordon' }, attachTo: document.body });
    await flushPromises();
}
describe('the dialog that stops a checklist', () => {
    it('says that anyone in the channels of the checklist can stop it, and names the channels', async () => {
        await mountDialog({ channels: vi.fn(async () => ['Police', 'FENZ']), stop: vi.fn() });
        const text = document.body.textContent ?? '';
        expect(text).toContain('Anyone in the channels of the checklist can stop it, not only the person who started it');
        expect(text).toContain('Police, FENZ');
        expect(text).toContain('deletes it and its tasks for everyone');
    });
    it('still says it, without the list, when the channels cannot be read', async () => {
        await mountDialog({ channels: vi.fn(async () => { throw new Error('Gateway'); }), stop: vi.fn() });
        const text = document.body.textContent ?? '';
        expect(text).toContain('Anyone in the channels of the checklist can stop it, not only the person who started it.');
        expect(text).not.toContain('Gateway');
    });
    it('stops the checklist only when asked to', async () => {
        const stop = vi.fn(async () => undefined);
        await mountDialog({ channels: vi.fn(async () => ['Police']), stop });
        expect(stop).not.toHaveBeenCalled();
        [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Stop and delete')?.click();
        await flushPromises();
        expect(stop).toHaveBeenCalledWith('c1');
        expect(wrapper?.emitted('stopped')).toHaveLength(1);
    });
});
