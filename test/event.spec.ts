import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import type { PluginAPI } from '@tak-ps/cloudtak';

const nav = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('vue-router', () => ({
    useRoute: () => ({ params: {}, query: {} }),
    useRouter: () => ({ push: nav.push, replace: vi.fn(), back: vi.fn(), hasRoute: () => true }),
}));

vi.mock('../lib/host.ts', () => ({
    host: { origin: () => 'https://cot.test', token: async () => 'tok', fetch: vi.fn() },
    saveBlob: vi.fn(),
}));

import EventCardRow from '../lib/EventCardRow.vue';
import EventTab from '../lib/EventTab.vue';
import ProgressStore from '../lib/progressStore.ts';
import type ExCheckRelay from '../lib/relay.ts';
import type { ChecklistDetails } from '../lib/types.ts';

const A = '4b57a120-5fa2-4ac5-9957-791dc30486c2';
const B = '4fdd7721-03a4-42cf-b8d2-a932c8d1c616';
const C = '0e88de25-8646-45d8-b11e-048ab90dd411';
const GONE = '9347a4e4-0914-425d-a847-10b977badf21';

type Change = { guid: string; name: string; tool: string };
const pushes = vi.hoisted(() => ({ listeners: new Set<(change: { guid: string; name: string; tool: string }) => void>() }));
const announce = (name: string) => pushes.listeners.forEach(listener => listener({ guid: 'g1', name, tool: 'ExCheck' } as Change));

function details(uid: string, name: string): ChecklistDetails {
    return {
        uid, name, description: '', startTime: '2026-12-12T09:40:00.000Z', templateName: 'Cordon and Evacuation',
        creatorUid: 'ANDROID-1', creatorCallsign: 'ALEX-IC', missions: [],
    };
}

const api = {
    missions: {
        subscribed: () => ({
            subscribe: (fn: (list: unknown[]) => void) => {
                fn([{ guid: 'g1', name: 'Op Kauri', writable: true }]);
                return { unsubscribe: () => undefined };
            },
        }),
        changes: () => ({
            subscribe: (fn: (change: Change) => void) => {
                pushes.listeners.add(fn);
                return { unsubscribe: () => pushes.listeners.delete(fn) };
            },
        }),
    },
    profile: { get: async () => 'SAM' },
    packages: { channels: async () => ['Police', 'FENZ'] },
} as unknown as PluginAPI;

type Relay = {
    [K in 'active' | 'templates' | 'progress' | 'start' | 'eventMetadata' | 'setEventMetadata']: ReturnType<typeof vi.fn>;
};

function stubRelay(metadata: Record<string, unknown> = { owner: 'alex', excheck: { checklists: [A, GONE] } }): Relay & ExCheckRelay {
    let current = metadata;
    const relay: Relay = {
        active: vi.fn(async () => [details(A, 'Waimakariri cordon'), details(B, 'Kaiapoi welfare centre'), details(C, 'Heli 2 safety brief')]),
        templates: vi.fn(async () => [{ uid: 'tpl', name: 'Cordon and Evacuation', description: '', creator: 'ALEX-IC', created: '2026-12-01T10:00:00.000Z' }]),
        progress: vi.fn(async (uid: string) => ({ uid, name: '', total: 12, done: uid === A ? 7 : 3, overdue: uid === A ? 2 : 0, read: '2026-12-12T10:25:00.000Z', missions: [] })),
        start: vi.fn(async () => ({ details: details('9a1e5c3e-1111-4222-8333-444455556666', 'Cordon and Evacuation'), columns: [], tasks: [] })),
        eventMetadata: vi.fn(async () => structuredClone(current)),
        setEventMetadata: vi.fn(async (_event: string, next: Record<string, unknown>) => { current = next; }),
    };
    return relay as Relay & ExCheckRelay;
}

let wrapper: VueWrapper | undefined;

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-12-12T10:30:00.000Z'));
    pushes.listeners.clear();
    nav.push.mockClear();
});

afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.body.innerHTML = '';
    vi.useRealTimers();
});

const event = (editable = true, metadata: Record<string, unknown> = { excheck: { checklists: [A] } }) => ({ id: 'e1', name: 'Waimakariri flooding', active: true, metadata, editable });

async function mountTab(relay: ExCheckRelay, e = event()): Promise<VueWrapper> {
    wrapper = mount(EventTab, { props: { api, relay, event: e }, attachTo: document.body });
    await flushPromises();
    return wrapper;
}

const button = (text: string) => {
    const found = [...document.body.querySelectorAll('button')].filter(b => b.textContent?.trim() === text).at(-1);
    if (!found) throw new Error(`No button "${text}"`);
    return found as HTMLButtonElement;
};


/** Tick a channel in the dialog that is open */
const tick = (name: string) => {
    const label = [...document.body.querySelectorAll('.channel-list label')].find(l => l.textContent?.trim() === name);
    if (!label) throw new Error(`No channel "${name}"`);
    (label.querySelector('input') as HTMLInputElement).click();
};

describe('the checklists tab of an Event', () => {
    it('lists the checklists the Event links to, read from the server, with their progress, and says one was stopped', async () => {
        const relay = stubRelay();
        const w = await mountTab(relay, event(true, {}));
        const rows = w.findAll('.checklist');
        expect(rows).toHaveLength(2);
        expect(rows[0].text()).toContain('Waimakariri cordon');
        expect(rows[0].text()).toContain('2 overdue');
        expect(rows[1].text()).toContain('stopped');
        expect(w.text()).not.toContain('Kaiapoi welfare centre');
        expect(relay.eventMetadata).toHaveBeenCalledWith('e1');
        expect(relay.progress).toHaveBeenCalledTimes(1);
    });

    it('opens a checklist', async () => {
        const w = await mountTab(stubRelay());
        await w.find('.checklist').trigger('click');
        expect(nav.push).toHaveBeenCalledWith({ name: 'home-menu-plugin-excheck-view', params: { uid: A } });
    });

    it('links an existing checklist, keeping what else is in the metadata, and reads the list again', async () => {
        const relay = stubRelay();
        await mountTab(relay);
        button('Link existing').click();
        await flushPromises();
        const select = document.body.querySelector('#excheck-pick-checklist') as HTMLSelectElement;
        expect([...select.options].map(o => o.textContent?.trim())).toEqual(['Choose a checklist', 'Kaiapoi welfare centre', 'Heli 2 safety brief']);
        select.value = B;
        select.dispatchEvent(new Event('change'));
        await flushPromises();
        button('Link').click();
        await flushPromises();
        expect(relay.setEventMetadata).toHaveBeenCalledWith('e1', { owner: 'alex', excheck: { checklists: [A, GONE, B] } });
        expect(relay.active).toHaveBeenCalledTimes(2);
    });

    it('starts a checklist, links it to the Event and opens it', async () => {
        const relay = stubRelay();
        await mountTab(relay);
        button('Start checklist').click();
        await flushPromises();
        tick('FENZ');
        await flushPromises();
        button('Start checklist').click();
        await flushPromises();
        expect(relay.start).toHaveBeenCalledTimes(1);
        expect(relay.start.mock.calls[0][1]).toMatchObject({ channels: ['FENZ'] });
        const started = '9a1e5c3e-1111-4222-8333-444455556666';
        expect(relay.setEventMetadata).toHaveBeenCalledWith('e1', { owner: 'alex', excheck: { checklists: [A, GONE, started] } });
        expect(nav.push).toHaveBeenCalledWith({ name: 'home-menu-plugin-excheck-view', params: { uid: started } });
    });

    it('says so when a checklist was started but could not be linked', async () => {
        const relay = stubRelay();
        relay.setEventMetadata.mockRejectedValue(new Error('The Event cannot be changed'));
        const w = await mountTab(relay);
        button('Start checklist').click();
        await flushPromises();
        tick('FENZ');
        await flushPromises();
        button('Start checklist').click();
        await flushPromises();
        expect(w.text()).toContain('The checklist was started but could not be linked to the Event: The Event cannot be changed');
        expect(nav.push).not.toHaveBeenCalled();
    });

    it('unlinks a checklist', async () => {
        const relay = stubRelay();
        const w = await mountTab(relay);
        await w.findAll('.checklist')[0].find('button').trigger('click');
        await flushPromises();
        expect(relay.setEventMetadata).toHaveBeenCalledWith('e1', { owner: 'alex', excheck: { checklists: [GONE] } });
        expect(nav.push).not.toHaveBeenCalled();
        expect(w.findAll('.checklist')).toHaveLength(1);
    });

    it('only shows the checklists to a user who may not change the Event', async () => {
        const w = await mountTab(stubRelay(), event(false));
        expect(w.findAll('.checklist')).toHaveLength(2);
        expect(w.findAll('button').map(b => b.text())).toEqual([]);
    });

    it('reads the progress of a linked checklist when the TAK Server says it changed, and not for another', async () => {
        const relay = stubRelay();
        await mountTab(relay);
        announce(B);
        await vi.advanceTimersByTimeAsync(600);
        expect(relay.progress).toHaveBeenCalledTimes(1);
        announce(A);
        await vi.advanceTimersByTimeAsync(600);
        expect(relay.progress).toHaveBeenCalledTimes(2);
    });

    it('stops listening when the tab is closed', async () => {
        const w = await mountTab(stubRelay());
        expect(pushes.listeners.size).toBe(1);
        w.unmount();
        wrapper = undefined;
        expect(pushes.listeners.size).toBe(0);
    });
});

describe('the checklist row on the card of an Event', () => {
    function mountRow(relay: ExCheckRelay, metadata: Record<string, unknown>) {
        const store = new ProgressStore(relay);
        wrapper = mount(EventCardRow, { props: { store, event: { id: 'e1', metadata } } });
        return { store, w: wrapper };
    }

    it('shows the progress of the checklists of the Event added up, and when it was read', async () => {
        const relay = stubRelay();
        const { w } = mountRow(relay, { excheck: { checklists: [A, B] } });
        await flushPromises();
        expect(w.text()).toContain('10/24');
        expect(w.text()).toContain('2 overdue');
        expect(w.find('.checklist-row').attributes('title')).toMatch(/^2 checklists, read at /);
    });

    it('shows nothing for an Event with no checklist, or one that was stopped', async () => {
        const relay = stubRelay();
        const none = mountRow(relay, {});
        await flushPromises();
        expect(none.w.find('.checklist-row').exists()).toBe(false);
        none.w.unmount();
        relay.progress.mockRejectedValue(new Error('gone'));
        const gone = mountRow(relay, { excheck: { checklists: [GONE] } });
        await flushPromises();
        expect(gone.w.find('.checklist-row').exists()).toBe(false);
    });

    it('reads the progress of a checklist again when it changed', async () => {
        const relay = stubRelay();
        const { store, w } = mountRow(relay, { excheck: { checklists: [A] } });
        await flushPromises();
        expect(w.text()).toContain('7/12');
        relay.progress.mockImplementation(async (uid: string) => ({ uid, name: '', total: 12, done: 9, overdue: 0, read: '2026-12-12T10:29:00.000Z' }));
        store.invalidate(A);
        await flushPromises();
        expect(w.text()).toContain('9/12');
        expect(w.text()).not.toContain('overdue');
    });
});
