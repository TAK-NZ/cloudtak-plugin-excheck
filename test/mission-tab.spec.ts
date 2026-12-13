import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import type { PluginAPI } from '@tak-ps/cloudtak';

const nav = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('vue-router', () => ({
    useRoute: () => ({ params: {}, query: {} }),
    useRouter: () => ({ push: nav.push, replace: vi.fn(), back: vi.fn() }),
}));

vi.mock('../lib/host.ts', () => ({
    host: { origin: () => 'https://cot.test', token: async () => 'tok', fetch: vi.fn() },
    saveBlob: vi.fn(),
}));

import MissionTab from '../lib/MissionTab.vue';
import type ExCheckRelay from '../lib/relay.ts';
import type { ChecklistDetails } from '../lib/types.ts';

type Change = { guid: string; name: string; tool: string };
const pushes = vi.hoisted(() => ({ listeners: new Set<(change: { guid: string; name: string; tool: string }) => void>() }));
const announce = (name: string) => pushes.listeners.forEach(listener => listener({ guid: 'g1', name, tool: 'ExCheck' } as Change));

function details(uid: string, name: string, missions: string[]): ChecklistDetails {
    return {
        uid, name, description: '', startTime: '2026-12-12T09:40:00.000Z', templateName: 'Cordon and Evacuation',
        creatorUid: 'ANDROID-1', creatorCallsign: 'ALEX-IC', missions,
    };
}

const api = {
    missions: {
        subscribed: () => ({
            subscribe: (fn: (list: unknown[]) => void) => {
                fn([{ guid: 'g1', name: 'Op Kauri', writable: true }, { guid: 'g2', name: 'Elsewhere', writable: true }]);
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
    [K in 'active' | 'templates' | 'progress' | 'start' | 'link' | 'dataSync']: ReturnType<typeof vi.fn>;
};

function stubRelay(): Relay & ExCheckRelay {
    const relay: Relay = {
        active: vi.fn(async () => [
            details('c1', 'Waimakariri cordon', ['Op Kauri']),
            details('c2', 'Kaiapoi welfare centre', ['Elsewhere']),
            details('c3', 'Heli 2 safety brief', []),
        ]),
        templates: vi.fn(async () => [{ uid: 'tpl', name: 'Cordon and Evacuation', description: '', creator: 'ALEX-IC', created: '2026-12-01T10:00:00.000Z' }]),
        progress: vi.fn(async (uid: string) => ({ uid, name: '', total: 12, done: 7, overdue: 2, read: '2026-12-12T10:00:00.000Z', missions: [] })),
        dataSync: vi.fn(async (name: string) => ({ guid: 'g1', name, checklists: [] })),
        start: vi.fn(async () => ({ details: details('c9', 'Cordon and Evacuation', []), columns: [], tasks: [] })),
        link: vi.fn(async () => undefined),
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

async function mountTab(relay: ExCheckRelay): Promise<VueWrapper> {
    wrapper = mount(MissionTab, {
        props: { api, relay, mission: { guid: 'g1', name: 'Op Kauri', tool: 'public' } },
        attachTo: document.body,
    });
    await flushPromises();
    return wrapper;
}

/** The last button with the text, which is the one of a dialog when the tab has a button with the same text */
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

describe('the checklists tab of a Data Sync', () => {
    it('lists the checklists linked to the Data Sync with their progress, and no others', async () => {
        const relay = stubRelay();
        const w = await mountTab(relay);
        const cards = w.findAll('.checklist');
        expect(cards).toHaveLength(1);
        expect(cards[0].text()).toContain('Waimakariri cordon');
        expect(cards[0].text()).toContain('2 overdue');
        expect(w.text()).not.toContain('Kaiapoi welfare centre');
        expect(relay.progress).toHaveBeenCalledTimes(1);
        expect(relay.progress).toHaveBeenCalledWith('c1');
    });

    it('opens a checklist', async () => {
        const w = await mountTab(stubRelay());
        await w.find('.checklist').trigger('click');
        expect(nav.push).toHaveBeenCalledWith({ name: 'home-menu-plugin-excheck-view', params: { uid: 'c1' } });
    });

    it('says there are none when nothing is linked', async () => {
        const relay = stubRelay();
        relay.active.mockResolvedValue([details('c3', 'Heli 2 safety brief', [])]);
        const w = await mountTab(relay);
        expect(w.findAll('.checklist')).toHaveLength(0);
        expect(w.text()).toContain('Checklists');
    });

    it('starts a checklist in this Data Sync and opens it', async () => {
        const relay = stubRelay();
        await mountTab(relay);
        button('Start checklist').click();
        await flushPromises();
        const sync = document.body.querySelector('#excheck-start-sync') as HTMLSelectElement;
        expect(sync.value).toBe('Op Kauri');
        // A checklist is started in the channels that are chosen, and not before one is
        expect(button('Start checklist').disabled).toBe(true);
        tick('Police');
        await flushPromises();
        button('Start checklist').click();
        await flushPromises();
        expect(relay.start).toHaveBeenCalledTimes(1);
        expect(relay.start.mock.calls[0][1]).toMatchObject({ channels: ['Police'] });
        expect(relay.link).toHaveBeenCalledWith('c9', 'Op Kauri');
        expect(nav.push).toHaveBeenCalledWith({ name: 'home-menu-plugin-excheck-view', params: { uid: 'c9' } });
    });

    it('offers the channels the user can write to, and says when there are none', async () => {
        const relay = stubRelay();
        await mountTab(relay);
        button('Start checklist').click();
        await flushPromises();
        const offered = [...document.body.querySelectorAll('.channel-list label')].map(l => l.textContent?.trim());
        expect(offered).toEqual(['Police', 'FENZ']);
        wrapper?.unmount();
        wrapper = undefined;
        document.body.innerHTML = '';
        const none = { ...api, packages: { channels: async () => [] } } as unknown as PluginAPI;
        wrapper = mount(MissionTab, { props: { api: none, relay: stubRelay(), mission: { guid: 'g1', name: 'Op Kauri', tool: 'public' } }, attachTo: document.body });
        await flushPromises();
        button('Start checklist').click();
        await flushPromises();
        expect(document.body.textContent).toContain('You are not subscribed to a channel you can write to.');
        expect(button('Start checklist').disabled).toBe(true);
    });

    it('lists a checklist the Data Sync says is linked to it, although the list of active checklists is behind', async () => {
        const relay = stubRelay();
        relay.active.mockResolvedValue([details('c1', 'Waimakariri cordon', []), details('c3', 'Heli 2 safety brief', [])]);
        relay.dataSync.mockResolvedValue({ guid: 'g1', name: 'Op Kauri', checklists: ['c1'] });
        const w = await mountTab(relay);
        expect(w.findAll('.checklist').map(c => c.text()).join(' ')).toContain('Waimakariri cordon');
        expect(w.findAll('.checklist')).toHaveLength(1);
        expect(relay.dataSync).toHaveBeenCalledWith('Op Kauri');
        // And still lists the checklists that the list says are linked when the Data Sync cannot be read
        relay.dataSync.mockRejectedValue(new Error('down'));
        wrapper?.unmount();
        const again = await mountTab(relay);
        expect(again.findAll('.checklist')).toHaveLength(0);
    });

    it('cannot start a checklist when there are no templates', async () => {
        const relay = stubRelay();
        relay.templates.mockResolvedValue([]);
        await mountTab(relay);
        expect(button('Start checklist').disabled).toBe(true);
    });

    it('links a checklist that is in another Data Sync, or in none, and reads the list again', async () => {
        const relay = stubRelay();
        const w = await mountTab(relay);
        button('Link existing').click();
        await flushPromises();
        const select = document.body.querySelector('#excheck-link-checklist') as HTMLSelectElement;
        expect([...select.options].map(o => o.textContent?.trim().replace(/\s+/g, ' '))).toEqual([
            'Choose a checklist', 'Kaiapoi welfare centre (now in Elsewhere)', 'Heli 2 safety brief',
        ]);
        select.value = 'c2';
        select.dispatchEvent(new Event('change'));
        await flushPromises();
        button('Link').click();
        await flushPromises();
        expect(relay.link).toHaveBeenCalledWith('c2', 'Op Kauri', undefined);
        expect(relay.active).toHaveBeenCalledTimes(2);
        expect(w.find('input[type="password"]').exists()).toBe(false);
    });

    it('reads the progress of a checklist when the TAK Server says it changed, and the list when it is not known', async () => {
        const relay = stubRelay();
        await mountTab(relay);
        announce('c1');
        await vi.advanceTimersByTimeAsync(600);
        expect(relay.progress).toHaveBeenCalledTimes(2);
        expect(relay.active).toHaveBeenCalledTimes(1);
        announce('started-in-atak');
        await vi.advanceTimersByTimeAsync(600);
        expect(relay.active).toHaveBeenCalledTimes(2);
    });

    it('stops listening when the tab is closed', async () => {
        const w = await mountTab(stubRelay());
        expect(pushes.listeners.size).toBe(1);
        w.unmount();
        wrapper = undefined;
        expect(pushes.listeners.size).toBe(0);
    });
});
