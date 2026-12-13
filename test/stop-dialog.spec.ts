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
async function mountDialog(relay: Partial<Record<'channels' | 'stop' | 'events' | 'linkEvent', ReturnType<typeof vi.fn>>>) {
    relay.events ??= vi.fn(async () => []);
    relay.linkEvent ??= vi.fn(async () => undefined);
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
describe('stopping a checklist that is on Events', () => {
    const UID = 'c1';
    const button = (text: string) => [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === text);
    const events = () => [
        { id: 'e1', name: 'Flood', active: true, metadata: { excheck: { checklists: ['8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111'] } } },
    ];
    it('takes the checklist off the Events that have it, then reports it as stopped', async () => {
        const linkEvent = vi.fn(async () => undefined);
        const stop = vi.fn(async () => undefined);
        await mountDialog({ channels: vi.fn(async () => []), stop, linkEvent, events: vi.fn(async () => events()) });
        wrapper?.setProps({ checklist: '8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111' });
        await flushPromises();
        button('Stop and delete')?.click();
        await flushPromises();
        expect(stop).toHaveBeenCalledTimes(1);
        expect(linkEvent).toHaveBeenCalledWith('e1', '8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111', false, 'Flood');
        expect(stop.mock.invocationCallOrder[0]).toBeLessThan(linkEvent.mock.invocationCallOrder[0]);
        expect(wrapper?.emitted('stopped')).toHaveLength(1);
    });
    it('touches no Event when the checklist is on none', async () => {
        const linkEvent = vi.fn(async () => undefined);
        await mountDialog({ channels: vi.fn(async () => []), stop: vi.fn(async () => undefined), linkEvent, events: vi.fn(async () => events()) });
        button('Stop and delete')?.click();
        await flushPromises();
        expect(linkEvent).not.toHaveBeenCalled();
        expect(wrapper?.emitted('stopped')).toHaveLength(1);
        expect(UID).toBe('c1');
    });
    it('says which Event it could not be taken off, and does not hide that the checklist is stopped', async () => {
        const linkEvent = vi.fn(async () => { throw new Error('You cannot change this Event'); });
        await mountDialog({ channels: vi.fn(async () => []), stop: vi.fn(async () => undefined), linkEvent, events: vi.fn(async () => events()) });
        wrapper?.setProps({ checklist: '8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111' });
        await flushPromises();
        button('Stop and delete')?.click();
        await flushPromises();
        expect(document.body.textContent).toContain('The checklist was stopped, but could not be taken off the Event Flood (You cannot change this Event). Unlink it there');
        expect(wrapper?.emitted('stopped')).toBeUndefined();
        expect(button('Stop and delete')).toBeUndefined();
        expect(button('Cancel')).toBeUndefined();
        button('Close')?.click();
        expect(wrapper?.emitted('stopped')).toHaveLength(1);
    });
    it('says so when the Events cannot be read, after the checklist was stopped', async () => {
        await mountDialog({ channels: vi.fn(async () => []), stop: vi.fn(async () => undefined), events: vi.fn(async () => { throw new Error('Gateway'); }) });
        button('Stop and delete')?.click();
        await flushPromises();
        expect(document.body.textContent).toContain('The checklist was stopped. The Events could not be read (Gateway), so it may still be listed on one of them as stopped');
    });
    it('does not look at the Events when the checklist could not be stopped', async () => {
        const events = vi.fn(async () => []);
        await mountDialog({ channels: vi.fn(async () => []), stop: vi.fn(async () => { throw new Error('Forbidden'); }), events });
        button('Stop and delete')?.click();
        await flushPromises();
        expect(events).not.toHaveBeenCalled();
        expect(document.body.textContent).toContain('Forbidden');
        expect(button('Stop and delete')).toBeDefined();
    });
});
