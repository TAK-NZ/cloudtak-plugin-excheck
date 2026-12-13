import { afterEach, describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import LinkEventDialog from '../lib/LinkEventDialog.vue';
import { coreServer } from './coreServer.ts';
import type { FakeEvent } from './coreServer.ts';
const CHECKLIST = '8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111';
const OTHER = '9e3a5d2f-8c1b-4a1f-8b63-1c2d5a7b2222';
let wrapper: VueWrapper | undefined;
afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
});
function events(): FakeEvent[] {
    return [
        { id: 'e1', name: 'Flood Waimakariri', active: true, metadata: { keep: 'me', excheck: { checklists: [OTHER] } } },
        { id: 'e2', name: 'Cordon Kaiapoi', active: true, metadata: { excheck: { checklists: [CHECKLIST] }, other: 1 } },
        { id: 'e3', name: 'Locked Event', active: true, metadata: {}, locked: true },
        { id: 'e4', name: 'Ended Event', active: false, metadata: {} },
    ];
}
function mountDialog(list = events(), opts: { groups?: Array<{ name: string; bitpos: number }>; checklistChannels?: string[] } = {}) {
    const server = coreServer(list, opts);
    wrapper = mount(LinkEventDialog, { props: { relay: server.relay, checklist: CHECKLIST, name: 'Cordon' }, attachTo: document.body });
    return server;
}
const boxes = () => [...document.body.querySelectorAll<HTMLInputElement>('.event-list input')];
const names = () => [...document.body.querySelectorAll('.event-list .form-check-label')].map(l => l.textContent?.trim());
describe('linking a checklist to Events from the checklist', () => {
    it('lists the Events that are going on, with the ones the checklist is linked to ticked, from a server that enforces the page size', async () => {
        const server = mountDialog();
        await flushPromises();
        // The newest first, and an Event that has ended is not offered
        expect(names()).toEqual(['Flood Waimakariri', 'Cordon Kaiapoi', 'Locked Event']);
        expect(boxes().map(b => b.checked)).toEqual([false, true, false]);
        // Every request was one the real route takes: this server refuses a page of more than 100
        expect(server.requests.length).toBeGreaterThan(0);
        expect(document.body.textContent).not.toContain('Validation Error');
    });
    it('links the checklist to an Event and keeps the rest of its metadata', async () => {
        const server = mountDialog();
        await flushPromises();
        const index = names().indexOf('Flood Waimakariri');
        boxes()[index].click();
        await flushPromises();
        expect(server.events[0].metadata).toEqual({ keep: 'me', excheck: { checklists: [OTHER, CHECKLIST] } });
        expect(boxes()[index].checked).toBe(true);
        expect(wrapper?.emitted('changed')).toHaveLength(1);
    });
    it('unlinks it from an Event it is linked to, and takes the key off when nothing else is in it', async () => {
        const server = mountDialog();
        await flushPromises();
        boxes()[names().indexOf('Cordon Kaiapoi')].click();
        await flushPromises();
        expect(server.events[1].metadata).toEqual({ other: 1 });
        expect(wrapper?.emitted('changed')).toHaveLength(1);
    });
    it('shows the error and puts the box back when the server refuses the change', async () => {
        const server = mountDialog();
        await flushPromises();
        const index = names().indexOf('Locked Event');
        boxes()[index].click();
        await flushPromises();
        expect(document.body.textContent).toContain('You cannot change this Event');
        expect(boxes()[index].checked).toBe(false);
        expect(server.events[2].metadata).toEqual({});
        expect(wrapper?.emitted('changed')).toBeUndefined();
    });
    it('filters the Events by name', async () => {
        mountDialog();
        await flushPromises();
        const filter = document.body.querySelector<HTMLInputElement>('input[type="text"]');
        if (!filter) throw new Error('No filter');
        filter.value = 'cordon';
        filter.dispatchEvent(new Event('input'));
        await flushPromises();
        expect(names()).toEqual(['Cordon Kaiapoi']);
    });
    it('says so when no Event is going on', async () => {
        mountDialog([{ id: 'e4', name: 'Ended Event', active: false, metadata: {} }]);
        await flushPromises();
        expect(document.body.textContent).toContain('There is no Event going on.');
    });
});
describe('the channels of an Event, in the choice of Events', () => {
    const groups = [{ name: 'Police', bitpos: 1 }, { name: 'FENZ', bitpos: 2 }];
    const list = (): FakeEvent[] => [
        { id: 'e1', name: 'Covered', active: true, metadata: {}, channels: [1] },
        { id: 'e2', name: 'Wider', active: true, metadata: {}, channels: [1, 2] },
    ];
    it('says which channels of an Event the checklist is not in, for each Event that has one', async () => {
        mountDialog(list(), { groups, checklistChannels: ['Police'] });
        await flushPromises();
        const text = document.body.textContent ?? '';
        expect(text).toContain('People in FENZ see this Event but would not see the checklist');
        expect(text.match(/would not see the checklist/g)).toHaveLength(1);
    });
    it('says nothing when the channels of the checklist are not known', async () => {
        mountDialog(list(), { groups });
        await flushPromises();
        expect(document.body.textContent).not.toContain('would not see the checklist');
    });
});
