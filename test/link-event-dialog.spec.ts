import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import LinkEventDialog from '../lib/LinkEventDialog.vue';
import type ExCheckRelay from '../lib/relay.ts';
import type { EventChoice } from '../lib/types.ts';
const CHECKLIST = '8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111';
const OTHER = '9e3a5d2f-8c1b-4a1f-8b63-1c2d5a7b2222';
let wrapper: VueWrapper | undefined;
afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
});
function events(): EventChoice[] {
    return [
        { id: 'e1', name: 'Flood Waimakariri', active: true, metadata: {} },
        { id: 'e2', name: 'Cordon Kaiapoi', active: true, metadata: { excheck: { checklists: [CHECKLIST] }, other: 1 } },
    ];
}
function mountDialog(over: Record<string, unknown> = {}) {
    const stored: Record<string, Record<string, unknown>> = {};
    const relay = {
        events: vi.fn(async () => events()),
        eventMetadata: vi.fn(async (id: string) => stored[id] ?? events().find(e => e.id === id)?.metadata ?? {}),
        setEventMetadata: vi.fn(async (id: string, metadata: Record<string, unknown>) => { stored[id] = metadata; }),
        ...over,
    };
    wrapper = mount(LinkEventDialog, { props: { relay: relay as unknown as ExCheckRelay, checklist: CHECKLIST, name: 'Cordon' }, attachTo: document.body });
    return relay;
}
const boxes = () => [...document.body.querySelectorAll<HTMLInputElement>('.event-list input')];
describe('linking a checklist to Events from the checklist', () => {
    it('lists the Events with the ones the checklist is linked to ticked', async () => {
        mountDialog();
        await flushPromises();
        expect(boxes().map(b => b.checked)).toEqual([false, true]);
        expect(document.body.textContent).toContain('Flood Waimakariri');
    });
    it('links the checklist to an Event and keeps the rest of its metadata', async () => {
        const relay = mountDialog({ eventMetadata: vi.fn(async () => ({ keep: 'me', excheck: { checklists: [OTHER] } })) });
        await flushPromises();
        boxes()[0].click();
        await flushPromises();
        expect(relay.setEventMetadata).toHaveBeenCalledWith('e1', { keep: 'me', excheck: { checklists: [OTHER, CHECKLIST] } });
        expect(boxes()[0].checked).toBe(true);
    });
    it('unlinks it from an Event it is linked to', async () => {
        const relay = mountDialog({ eventMetadata: vi.fn(async () => ({ other: 1, excheck: { checklists: [CHECKLIST] } })) });
        await flushPromises();
        boxes()[1].click();
        await flushPromises();
        expect(relay.setEventMetadata).toHaveBeenCalledWith('e2', { other: 1 });
        expect(boxes()[1].checked).toBe(false);
    });
    it('shows the error and puts the box back when the Event cannot be changed', async () => {
        mountDialog({ setEventMetadata: vi.fn(async () => { throw new Error('You cannot change this Event'); }) });
        await flushPromises();
        boxes()[0].click();
        await flushPromises();
        expect(document.body.textContent).toContain('You cannot change this Event');
        expect(boxes()[0].checked).toBe(false);
    });
    it('filters the Events by name', async () => {
        mountDialog();
        await flushPromises();
        const filter = document.body.querySelector<HTMLInputElement>('input[type="text"]');
        if (!filter) throw new Error('No filter');
        filter.value = 'cordon';
        filter.dispatchEvent(new Event('input'));
        await flushPromises();
        expect(boxes()).toHaveLength(1);
        expect(document.body.textContent).toContain('Cordon Kaiapoi');
    });
    it('says so when no Event is going on, and when the list cannot be read', async () => {
        mountDialog({ events: vi.fn(async () => []) });
        await flushPromises();
        expect(document.body.textContent).toContain('There is no Event going on.');
        wrapper?.unmount();
        mountDialog({ events: vi.fn(async () => { throw new Error('Gateway'); }) });
        await flushPromises();
        expect(document.body.textContent).toContain('Gateway');
    });
});
