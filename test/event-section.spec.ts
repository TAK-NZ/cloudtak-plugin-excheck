import { afterEach, describe, expect, it, vi } from 'vitest';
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
import EventSection from '../lib/EventSection.vue';
import EventTab from '../lib/EventTab.vue';
import type ExCheckRelay from '../lib/relay.ts';
const A = '4b57a120-5fa2-4ac5-9957-791dc30486c2';
const B = '4fdd7721-03a4-42cf-b8d2-a932c8d1c616';
function details(uid: string, name: string) {
    return { uid, name, description: '', startTime: '2026-12-12T09:40:00.000Z', templateName: 'Cordon and Evacuation', creatorUid: 'ANDROID-1', creatorCallsign: 'ALEX-IC', missions: [] };
}
const api = {
    missions: {
        subscribed: () => ({ subscribe: (fn: (list: unknown[]) => void) => { fn([]); return { unsubscribe: () => undefined }; } }),
        changes: () => ({ subscribe: () => ({ unsubscribe: () => undefined }) }),
    },
    profile: { get: async () => 'SAM' },
    packages: { channels: async () => ['Police'] },
} as unknown as PluginAPI;
function stubRelay(templates = 1) {
    return {
        active: vi.fn(async () => [details(A, 'Waimakariri cordon'), details(B, 'Kaiapoi welfare centre')]),
        templates: vi.fn(async () => Array.from({ length: templates }, (_, i) => ({ uid: `tpl${i}`, name: 'Cordon and Evacuation', description: '', creator: 'ALEX-IC', created: '2026-12-01T10:00:00.000Z' }))),
        progress: vi.fn(async (uid: string) => ({ uid, name: '', total: 12, done: 7, overdue: 2, read: '2026-12-12T10:25:00.000Z', missions: [] })),
        eventMetadata: vi.fn(async () => ({ excheck: { checklists: [A] } })),
        setEventMetadata: vi.fn(async () => undefined),
        start: vi.fn(),
        linkEvent: vi.fn(),
    } as unknown as ExCheckRelay;
}
let wrapper: VueWrapper | undefined;
afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.body.innerHTML = '';
});
const event = (editable = true, metadata: Record<string, unknown> = { excheck: { checklists: [A] } }) => ({ id: 'e1', name: 'Waimakariri flooding', active: true, metadata, editable });
async function mountSection(relay: ExCheckRelay, e = event()): Promise<VueWrapper> {
    wrapper = mount(EventSection, { props: { api, relay, event: e }, attachTo: document.body });
    await flushPromises();
    return wrapper;
}
const iconButton = (title: string) => document.body.querySelector<HTMLElement>(`[title="${title}"]`);
describe('the Checklists section in the Details of an Event', () => {
    it('has the heading and the count of the checklists the Event has, and lists them', async () => {
        const w = await mountSection(stubRelay());
        expect(w.text()).toContain('Checklists');
        expect(w.text()).toContain('Waimakariri cordon');
        expect(w.text()).toContain('7/12');
        // A badge with the count, as the Data Syncs section has
        expect(w.find('section .subheader + *').exists()).toBe(true);
    });
    it('has the buttons to start a checklist and to link one, which open the same dialogs as the tab', async () => {
        await mountSection(stubRelay());
        expect(iconButton('Start a checklist for this Event')).not.toBeNull();
        expect(iconButton('Link an existing checklist')).not.toBeNull();
        iconButton('Start a checklist for this Event')?.click();
        await flushPromises();
        // The dialog of the tab does not offer an Event: the checklist is made for this one
        expect(document.body.textContent).toContain('Start checklist');
        expect(document.body.querySelector('#excheck-start-event')).toBeNull();
    });
    it('opens the choice of a checklist to link, with the ones that are not linked yet', async () => {
        await mountSection(stubRelay());
        iconButton('Link an existing checklist')?.click();
        await flushPromises();
        expect(document.body.textContent).toContain('Link a checklist to Waimakariri flooding');
        expect(document.body.textContent).toContain('Kaiapoi welfare centre');
    });
    it('asks the page to read the Event again after a checklist is linked, and again after one is unlinked', async () => {
        const refresh = vi.fn();
        wrapper = mount(EventSection, { props: { api, relay: stubRelay(), event: event(), refresh }, attachTo: document.body });
        await flushPromises();
        iconButton('Link an existing checklist')?.click();
        await flushPromises();
        const select = document.body.querySelector<HTMLSelectElement>('#excheck-pick-checklist');
        if (!select) throw new Error('No choice of checklist');
        select.value = B;
        select.dispatchEvent(new Event('change'));
        await flushPromises();
        [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Link')?.click();
        await flushPromises();
        expect(refresh).toHaveBeenCalledTimes(1);
        [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Unlink')?.click();
        await flushPromises();
        expect(refresh).toHaveBeenCalledTimes(2);
    });
    it('shows the count of the Event as the page gives it, which changes when the page reads the Event again', async () => {
        const w = await mountSection(stubRelay(), event(true, {}));
        const heading = () => w.find('.subheader').element.parentElement?.textContent?.replace(/\s+/g, '') ?? '';
        expect(heading()).toBe('Checklists');
        await w.setProps({ event: event(true, { excheck: { checklists: [A, B] } }) });
        expect(heading()).toBe('Checklists2');
    });
    it('has no buttons for a user who may not change the Event', async () => {
        await mountSection(stubRelay(), event(false));
        expect(iconButton('Start a checklist for this Event')).toBeNull();
        expect(iconButton('Link an existing checklist')).toBeNull();
    });
    it('does not open the start dialog when there is no template to start from', async () => {
        await mountSection(stubRelay(0));
        iconButton('Start a checklist for this Event')?.click();
        await flushPromises();
        expect(document.body.textContent).not.toContain('Template');
    });
});
describe('the tab of an Event, as it is drawn inside the Details', () => {
    it('shows only the checklists, without its own heading, buttons or note', async () => {
        wrapper = mount(EventTab, { props: { api, relay: stubRelay(), event: event(), embedded: true }, attachTo: document.body });
        await flushPromises();
        expect(wrapper.text()).toContain('Waimakariri cordon');
        expect(wrapper.text()).not.toContain('Checklists of this Event');
        expect(wrapper.text()).not.toContain('Start checklist');
        expect(wrapper.text()).not.toContain('The link is kept in the metadata');
    });
    it('keeps them on its own tab', async () => {
        wrapper = mount(EventTab, { props: { api, relay: stubRelay(), event: event() }, attachTo: document.body });
        await flushPromises();
        expect(wrapper.text()).toContain('Checklists of this Event');
        expect(wrapper.text()).toContain('Start checklist');
    });
});
describe('a checklist that is not in all the channels of its Event', () => {
    const relayWith = (eventChannels: string[], own: string[] | Error) => Object.assign(stubRelay(), {
        eventChannelNames: vi.fn(async () => eventChannels),
        channels: vi.fn(async () => { if (own instanceof Error) throw own; return own; }),
    }) as unknown as ExCheckRelay;
    it('says which channels of the Event it is not in', async () => {
        wrapper = mount(EventTab, { props: { api, relay: relayWith(['Police', 'FENZ'], ['Police']), event: event() }, attachTo: document.body });
        await flushPromises();
        expect(wrapper.text()).toContain('Not seen by FENZ');
    });
    it('says nothing when it is in all of them, or when its channels cannot be read, or when the Event has none the user can name', async () => {
        for (const relay of [relayWith(['Police'], ['Police', 'FENZ']), relayWith(['Police'], new Error('403')), relayWith([], ['Police'])]) {
            wrapper = mount(EventTab, { props: { api, relay, event: event() }, attachTo: document.body });
            await flushPromises();
            expect(wrapper.text()).not.toContain('Not seen by');
            wrapper.unmount();
        }
    });
    it('starts a checklist for the Event in the channels of the Event', async () => {
        wrapper = mount(EventTab, { props: { api, relay: relayWith(['Police'], ['Police']), event: event() }, attachTo: document.body });
        await flushPromises();
        [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Start checklist')?.click();
        await flushPromises();
        const ticked = [...document.body.querySelectorAll('.channel-list label')].filter(l => l.querySelector('input')?.checked).map(l => l.querySelector('.channel-name')?.textContent?.trim());
        expect(ticked).toEqual(['Police']);
        expect(document.body.textContent).toContain('The channels of the Event are ticked to begin with');
    });
});
