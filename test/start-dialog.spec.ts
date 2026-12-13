import { afterEach, describe, expect, it } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import StartDialog from '../lib/StartDialog.vue';
import { coreServer } from './coreServer.ts';
import type { FakeEvent } from './coreServer.ts';
import type { TemplateListItem } from '../lib/types.ts';
const UID = '8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111';
let wrapper: VueWrapper | undefined;
afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
});
const events = (): FakeEvent[] => [
    { id: 'e1', name: 'Flood Waimakariri', active: true, metadata: { keep: 'me' } },
    { id: 'e2', name: 'Locked Event', active: true, metadata: {}, locked: true },
];
async function mountDialog(opts: { withEvents?: boolean; initialEvent?: string; missionStatus?: number; mission?: string; templates?: TemplateListItem[]; channels?: string[]; selected?: string } = {}) {
    const server = coreServer(events(), { missionStatus: opts.missionStatus });
    const list = await server.relay.events();
    wrapper = mount(StartDialog, {
        props: {
            relay: server.relay,
            templates: opts.templates ?? [{ uid: 'tpl', name: 'Cordon and Evacuation', description: '', creator: 'SAM', created: '2026-12-01T10:00:00.000Z' }],
            missions: [{ guid: 'g1', name: 'Op Kauri', writable: true }],
            channels: opts.channels ?? ['Police'],
            selected: opts.selected,
            initialChannels: opts.templates ? undefined : ['Police'],
            initialMission: opts.mission,
            callsign: 'SAM',
            events: opts.withEvents === false ? undefined : list,
            initialEvent: opts.initialEvent,
        },
        attachTo: document.body,
    });
    await flushPromises();
    return server;
}
const select = () => document.body.querySelector<HTMLSelectElement>('#excheck-start-event');
const startButton = () => [...document.body.querySelectorAll('button')].find(b => /^(Start checklist|Starting)$/.test(b.textContent?.trim() ?? ''));
async function choose(id: string): Promise<void> {
    const el = select();
    if (!el) throw new Error('No Event choice');
    el.value = id;
    el.dispatchEvent(new Event('change'));
    await flushPromises();
}
describe('starting a checklist with an Event', () => {
    it('offers the Events, none to begin with, and starts the checklist linked to the one chosen', async () => {
        const server = await mountDialog();
        expect([...(select()?.options ?? [])].map(o => o.textContent?.trim())).toEqual(['None', 'Flood Waimakariri', 'Locked Event']);
        expect(select()?.value).toBe('');
        await choose('e1');
        startButton()?.click();
        await flushPromises();
        expect(server.events[0].metadata).toEqual({ keep: 'me', excheck: { checklists: [UID] } });
        expect(wrapper?.emitted('started')).toEqual([[UID]]);
    });
    it('links nothing when no Event is chosen', async () => {
        const server = await mountDialog();
        startButton()?.click();
        await flushPromises();
        expect(server.requests.filter(r => r.method === 'PATCH')).toHaveLength(0);
        expect(wrapper?.emitted('started')).toEqual([[UID]]);
    });
    it('begins with the Event it was given, when that Event is one of the choices', async () => {
        await mountDialog({ initialEvent: 'e1' });
        expect(select()?.value).toBe('e1');
        wrapper?.unmount();
        await mountDialog({ initialEvent: 'gone' });
        expect(select()?.value).toBe('');
    });
    it('does not offer an Event when it was not given any, as in the tab of an Event', async () => {
        const server = await mountDialog({ withEvents: false });
        expect(select()).toBeNull();
        startButton()?.click();
        await flushPromises();
        expect(server.requests.filter(r => r.method === 'PATCH')).toHaveLength(0);
        expect(wrapper?.emitted('started')).toEqual([[UID]]);
    });
    it('says what could not be linked and offers to open the checklist, which is started, when the Event refuses', async () => {
        const server = await mountDialog();
        await choose('e2');
        startButton()?.click();
        await flushPromises();
        expect(document.body.textContent).toContain('The checklist was started, but could not be linked to the Event Locked Event (You cannot change this Event)');
        expect(wrapper?.emitted('started')).toBeUndefined();
        expect(server.events[1].metadata).toEqual({});
        // The checklist is not started a second time
        expect(startButton()).toBeUndefined();
        const open = [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Open the checklist');
        open?.click();
        expect(wrapper?.emitted('started')).toEqual([[UID]]);
        expect(server.requests.filter(r => r.method === 'POST' && r.path.endsWith('/start'))).toHaveLength(1);
    });
    it('tells the same when the Data Sync refuses, instead of only writing to the console', async () => {
        await mountDialog({ missionStatus: 403, mission: 'Op Kauri' });
        startButton()?.click();
        await flushPromises();
        expect(document.body.textContent).toContain('could not be linked to the Data Sync Op Kauri');
        expect(wrapper?.emitted('started')).toBeUndefined();
    });
});
const template = (uid: string, name: string, channels?: string[]): TemplateListItem => ({ uid, name, description: '', creator: 'SAM', created: '2026-12-01T10:00:00.000Z', ...(channels ? { channels } : {}) });
const ticked = () => [...document.body.querySelectorAll<HTMLInputElement>('.channel-list label')].filter(l => l.querySelector('input')?.checked).map(l => l.querySelector('.channel-name')?.textContent?.trim());
const startRequest = (server: Awaited<ReturnType<typeof mountDialog>>) => server.requests.find(r => r.method === 'POST' && r.path.endsWith('/start'));
describe('the channels of a template when a checklist is started from it', () => {
    it('ticks the channels the template was stored in, says so, and starts the checklist in them', async () => {
        const server = await mountDialog({ templates: [template('t1', 'Cordon', ['Police', 'FENZ'])], channels: ['Police', 'FENZ', 'Fire'] });
        // In the order the channels are listed in
        expect(ticked()).toEqual(['Police', 'FENZ']);
        expect(document.body.textContent).toContain('The channels of the template are ticked to begin with');
        startButton()?.click();
        await flushPromises();
        expect((startRequest(server)?.body as { channels: string[] }).channels.sort()).toEqual(['FENZ', 'Police']);
    });
    it('follows the template when another is chosen, until the user has ticked channels of their own', async () => {
        await mountDialog({ templates: [template('t1', 'Cordon', ['Police']), template('t2', 'Welfare', ['FENZ']), template('t3', 'Heli', ['Fire'])], channels: ['Police', 'FENZ', 'Fire'] });
        const choose = async (uid: string) => {
            const el = document.body.querySelector<HTMLSelectElement>('#excheck-start-template');
            if (!el) throw new Error('No template choice');
            el.value = uid;
            el.dispatchEvent(new Event('change'));
            await flushPromises();
        };
        expect(ticked()).toEqual(['Police']);
        await choose('t2');
        expect(ticked()).toEqual(['FENZ']);
        // The user ticks one more: the next template leaves the choice alone
        document.body.querySelectorAll<HTMLInputElement>('.channel-list input')[0].click();
        await flushPromises();
        expect(ticked()).toEqual(['Police', 'FENZ']);
        await choose('t3');
        expect(ticked()).toEqual(['Police', 'FENZ']);
        expect(document.body.textContent).not.toContain('The channels of the template are ticked to begin with');
    });
    it('ticks nothing for a template whose channels are not known, and keeps the choice when the template changes to one', async () => {
        await mountDialog({ templates: [template('t1', 'Made in ATAK'), template('t2', 'Welfare', ['FENZ'])], channels: ['Police', 'FENZ'] });
        expect(ticked()).toEqual([]);
        expect(document.body.textContent).not.toContain('ticked to begin with');
        expect(startButton()?.disabled).toBe(true);
    });
    it('leaves out a channel the user cannot write to, and names it, and starts in the others', async () => {
        const server = await mountDialog({ templates: [template('t1', 'Cordon', ['Police', 'Defence'])], channels: ['Police', 'FENZ'] });
        expect(ticked()).toEqual(['Police']);
        expect(document.body.textContent).toContain('The template is also in Defence, which you cannot write to, so the checklist is not.');
        startButton()?.click();
        await flushPromises();
        expect((startRequest(server)?.body as { channels: string[] }).channels).toEqual(['Police']);
    });
    it('ticks nothing, and says why, when the user can write to none of the channels of the template', async () => {
        await mountDialog({ templates: [template('t1', 'Cordon', ['Defence'])], channels: ['Police'] });
        expect(ticked()).toEqual([]);
        expect(document.body.textContent).toContain('The template is also in Defence');
        expect(startButton()?.disabled).toBe(true);
    });
    it('begins with the template that was asked for', async () => {
        await mountDialog({ templates: [template('t1', 'Cordon', ['Police']), template('t2', 'Welfare', ['FENZ'])], channels: ['Police', 'FENZ'], selected: 't2' });
        expect(ticked()).toEqual(['FENZ']);
    });
});
