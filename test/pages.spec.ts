/* eslint-disable vue/one-component-per-file */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';

const nav = vi.hoisted(() => ({
    push: vi.fn(),
    replace: vi.fn(),
    route: { params: { uid: 'c1' } as Record<string, string>, query: {} as Record<string, string> },
}));

vi.mock('vue-router', () => ({
    useRoute: () => nav.route,
    useRouter: () => ({ push: nav.push, replace: nav.replace, back: vi.fn(), hasRoute: () => true, resolve: () => ({ matched: [{}] }) }),
}));

vi.mock('../lib/host.ts', () => ({
    host: { origin: () => 'https://cot.test', token: async () => 'tok', fetch: vi.fn() },
    saveBlob: vi.fn(),
}));

// The host menu template: a pass-through that shows its slots
vi.mock('../../../src/components/CloudTAK/util/MenuTemplate.vue', () => ({
    default: defineComponent({
        name: 'MenuTemplate',
        props: { name: { type: String, default: '' } },
        setup(props, { slots }) {
            return () => h('div', { 'data-test': 'menu', 'data-name': props.name }, [slots.buttons?.(), slots.default?.()]);
        },
    }),
}));

vi.mock('../../../src/components/CloudTAK/util/StandardItem.vue', () => ({
    default: defineComponent({
        name: 'StandardItem',
        setup(_props, { slots, attrs }) {
            return () => h('div', { 'data-test': 'item', onClick: attrs.onClick as () => void }, slots.default?.());
        },
    }),
}));

import ChecklistPage from '../lib/ChecklistPage.vue';
import ChecklistsPage from '../lib/ChecklistsPage.vue';
import { RelayError } from '../lib/relay.ts';
import type ExCheckRelay from '../lib/relay.ts';
import type { Checklist, ChecklistTask } from '../lib/types.ts';
import { checklist } from './fixtures.ts';

/** The announcements of the TAK Server, which a test sends with `announce` */
const pushes = vi.hoisted(() => ({ listeners: new Set<(change: { guid: string; name: string; tool: string }) => void>() }));
const announce = (name: string) => pushes.listeners.forEach(listener => listener({ guid: 'g', name, tool: 'ExCheck' }));
function stubApi(callsign = 'SAM'): PluginAPI {
    return {
        missions: {
            changes: (tool: string) => ({
                subscribe: (fn: (change: { guid: string; name: string; tool: string }) => void) => {
                    expect(tool).toBe('ExCheck');
                    pushes.listeners.add(fn);
                    return { unsubscribe: () => pushes.listeners.delete(fn) };
                },
            }),
            subscribed: () => ({
                subscribe: (fn: (list: unknown[]) => void) => {
                    fn([{ guid: 'g1', name: 'Op Kauri', writable: true }]);
                    return { unsubscribe: () => undefined };
                },
            }),
        },
        profile: { get: async () => callsign },
        packages: { channels: async () => ['Police', 'FENZ'] },
    } as unknown as PluginAPI;
}

type Relay = {
    [K in 'checklist' | 'task' | 'putTask' | 'active' | 'templates' | 'progress' | 'deleteTemplate' | 'dataSync' | 'channels' | 'setChannels' | 'events']: ReturnType<typeof vi.fn>;
};

function stubRelay(list: Checklist = checklist()): Relay & ExCheckRelay {
    const relay: Relay = {
        checklist: vi.fn(async () => structuredClone(list)),
        task: vi.fn(async (_checklist: string, uid: string) => structuredClone(list.tasks.find(t => t.uid === uid) as ChecklistTask)),
        putTask: vi.fn(async () => ({ created: false })),
        active: vi.fn(async () => [list.details]),
        templates: vi.fn(async () => [{ uid: 'tpl', name: 'Cordon and Evacuation', description: '', creator: 'ALEX-IC', created: '2026-12-01T10:00:00.000Z' }]),
        progress: vi.fn(async () => ({ uid: 'c1', name: list.details.name, total: 5, done: 2, overdue: 1, read: '2026-12-12T10:00:00.000Z', missions: list.details.missions })),
        dataSync: vi.fn(async (name: string) => ({ guid: `guid-of-${name}`, name, checklists: [] })),
        channels: vi.fn(async () => ['Police']),
        setChannels: vi.fn(async (_checklist: string, channels: string[]) => channels),
        deleteTemplate: vi.fn(async () => undefined),
        // The Events that are going on: none unless a test says so
        events: vi.fn(async () => []),
    };
    return relay as Relay & ExCheckRelay;
}

let wrapper: VueWrapper | undefined;

beforeEach(() => {
    pushes.listeners.clear();
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'setTimeout', 'clearTimeout', 'Date'] });
    vi.setSystemTime(new Date('2026-12-12T10:30:00.000Z'));
    nav.push.mockClear();
    nav.replace.mockClear();
    nav.route.params = { uid: 'c1' };
});

afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    vi.useRealTimers();
});

async function mountChecklist(relay: ExCheckRelay, api = stubApi()): Promise<VueWrapper> {
    wrapper = mount(ChecklistPage, { props: { api, relay } });
    await flushPromises();
    return wrapper;
}

const cards = (w: VueWrapper) => w.findAll('.task');
const card = (w: VueWrapper, text: string) => {
    const found = cards(w).find(c => c.text().includes(text));
    if (!found) throw new Error(`No task with "${text}"`);
    return found;
};

describe('the checklist page', () => {
    it('shows the checklist, its progress and its tasks under their headings', async () => {
        const w = await mountChecklist(stubRelay());

        expect(w.find('[data-test="menu"]').attributes('data-name')).toBe('Waimakariri cordon');
        expect(w.text()).toContain('2/5');
        expect(w.text()).toContain('2 overdue');
        expect(w.text()).toContain('Op Kauri');
        expect(w.text()).toContain('Phase 1');
        expect(w.text()).toContain('Phase 2');
        expect(cards(w)).toHaveLength(5);
    });

    it('completes a task: reads it first, then sends the whole task with the callsign of the user', async () => {
        const relay = stubRelay();
        const w = await mountChecklist(relay);

        await card(w, 'Register residents').find('button.check').trigger('click');
        await flushPromises();

        expect(relay.task).toHaveBeenCalledWith('c1', 't3');
        expect(relay.putTask).toHaveBeenCalledTimes(1);
        const [checklistUid, sent] = relay.putTask.mock.calls[0] as [string, ChecklistTask];
        expect(checklistUid).toBe('c1');
        expect(sent).toMatchObject({
            uid: 't3',
            status: 'Complete (late)',
            completeBy: 'SAM',
            values: ['Register residents', 'NZTA', 'T+00:45'],
            number: 4,
        });
        expect(sent.completeDTG).toBe('2026-12-12T10:30:00.000Z');
        expect(w.text()).toContain('3/5');
    });

    it('reopens a task that is done', async () => {
        const relay = stubRelay();
        const w = await mountChecklist(relay);

        await card(w, 'Close the bridge').find('button.check').trigger('click');
        await flushPromises();

        const sent = relay.putTask.mock.calls[0][1] as ChecklistTask;
        expect(sent.status).toBe('Pending');
        expect('completeBy' in sent).toBe(false);
        expect(w.text()).toContain('1/5');
    });

    it('does not overwrite a task that someone else changed, and says so', async () => {
        const relay = stubRelay();
        relay.task.mockImplementation(async (_c: string, uid: string) => {
            const current = structuredClone(checklist().tasks.find(t => t.uid === uid) as ChecklistTask);
            return { ...current, status: 'Complete' as const, completeBy: 'DAVE', completeDTG: '2026-12-12T10:29:00.000Z' };
        });
        const w = await mountChecklist(relay);

        await card(w, 'Register residents').find('button.check').trigger('click');
        await flushPromises();

        expect(relay.putTask).not.toHaveBeenCalled();
        expect(w.find('[role="status"]').text()).toContain('was changed by someone else');
        // The task shows what the server has
        expect(card(w, 'Register residents').text()).toContain('DAVE');
        expect(w.text()).toContain('3/5');
    });

    it('puts a task back and shows the error when the save fails', async () => {
        const relay = stubRelay();
        relay.putTask.mockRejectedValue(new RelayError(502, 'The TAK Server could not complete the task'));
        const w = await mountChecklist(relay);

        await card(w, 'Register residents').find('button.check').trigger('click');
        await flushPromises();

        expect(w.text()).toContain('The TAK Server could not complete the task');
        expect(w.text()).toContain('2/5');
    });

    it('counts down to a time after the start on the task', async () => {
        const list = checklist();
        // Started at 09:40, the task is due 45 minutes after it
        list.tasks[4].dueDTG = undefined;
        const w = await mountChecklist(stubRelay(list));
        expect(card(w, 'Register residents').text()).toMatch(/due .+, 5 min ago/);
        expect(card(w, 'Register residents').text()).not.toContain('T+00:45');
        expect(card(w, 'Hand over').text()).toMatch(/due .+, in 1 h 10 min/);
    });
    it('keeps a change the TAK Server saved although it answered 404 afterwards, and says so', async () => {
        const relay = stubRelay();
        relay.putTask.mockRejectedValue(new RelayError(404, 'The task was not found on the TAK Server'));
        relay.task.mockImplementation(async (_c: string, uid: string) => {
            const current = structuredClone(checklist().tasks.find(t => t.uid === uid) as ChecklistTask);
            if (relay.putTask.mock.calls.length === 0) return current;
            const sent = relay.putTask.mock.calls[0][1] as ChecklistTask;
            return { ...current, status: sent.status, completeBy: sent.completeBy, completeDTG: sent.completeDTG };
        });
        const w = await mountChecklist(relay);
        await card(w, 'Register residents').find('button.check').trigger('click');
        await flushPromises();
        expect(w.find('[role="status"]').text()).toContain('The change is saved');
        expect(w.text()).not.toContain('no longer exists');
        expect(w.text()).toContain('3/5');
    });
    it('says the task no longer exists when the TAK Server answers 404 and does not have the change', async () => {
        const relay = stubRelay();
        relay.putTask.mockRejectedValue(new RelayError(404, 'The task was not found on the TAK Server'));
        const w = await mountChecklist(relay);
        await card(w, 'Register residents').find('button.check').trigger('click');
        await flushPromises();
        expect(w.find('[role="status"]').text()).toContain('no longer exists');
        expect(w.text()).toContain('2/5');
    });
    it('opens the Data Sync the checklist is linked to, when the user is subscribed to it', async () => {
        const w = await mountChecklist(stubRelay());
        await w.find('button[title="Open the Data Sync Op Kauri"]').trigger('click');
        expect(nav.push).toHaveBeenCalledWith('/menu/missions/g1');
    });
    it('opens a Data Sync the user is not subscribed to, which the page of the Data Sync offers to subscribe to', async () => {
        const list = checklist();
        list.details.missions = ['Elsewhere'];
        const relay = stubRelay(list);
        const w = await mountChecklist(relay);
        await w.find('button[title="Open the Data Sync Elsewhere"]').trigger('click');
        await flushPromises();
        expect(relay.dataSync).toHaveBeenCalledWith('Elsewhere');
        expect(nav.push).toHaveBeenCalledWith('/menu/missions/guid-of-Elsewhere');
    });
    it('says why a Data Sync could not be opened', async () => {
        const list = checklist();
        list.details.missions = ['Elsewhere'];
        const relay = stubRelay(list);
        relay.dataSync.mockRejectedValue(new RelayError(404, 'The Data Sync was not found on the TAK Server'));
        const w = await mountChecklist(relay);
        await w.find('button[title="Open the Data Sync Elsewhere"]').trigger('click');
        await flushPromises();
        expect(nav.push).not.toHaveBeenCalled();
        expect(w.find('button[title^="The Data Sync could not be opened"]').attributes('title')).toContain('not found');
    });
    it('changes the channels of the checklist for its owner, with the channels of the checklist ticked', async () => {
        const relay = stubRelay();
        relay.channels.mockResolvedValue(['Police', 'Old channel']);
        const w = await mountChecklist(relay);
        // The menu is the host's dropdown, which a test does not open: the item sets this
        (w.vm as unknown as { editingChannels: boolean }).editingChannels = true;
        await flushPromises();
        const boxes = [...document.body.querySelectorAll('.channel-list label')].map(l => [l.querySelector('.channel-name')?.textContent?.trim(), (l.querySelector('input') as HTMLInputElement).checked]);
        // The channels the user can write to, and the one the checklist has that the user is not in any more
        expect(boxes).toEqual([['FENZ', false], ['Old channel', true], ['Police', true]]);
        // The one the user cannot write to is marked, and the dialog says what that means
        const marked = [...document.body.querySelectorAll('.channel-list label')].filter(l => l.textContent?.includes('read only')).map(l => l.querySelector('.channel-name')?.textContent?.trim());
        expect(marked).toEqual(['Old channel']);
        expect(document.body.textContent).toContain('also in channels you can only read');
        const save = () => [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Save channels') as HTMLButtonElement;
        expect(save().disabled).toBe(true);
        expect(document.body.textContent).toContain('Only people in the channels you tick can see this checklist');
        expect(document.body.textContent).toContain('Only the person who started the checklist can change them');
        // Two channels are ticked: seen on a TAK Server, a task ticked by someone in only one of them is not seen by someone in only the other
        expect(document.body.textContent).toContain('people who are only in one of them may not see a task that someone in another one ticked');
        (document.body.querySelectorAll('.channel-list label input')[1] as HTMLInputElement).click();
        await flushPromises();
        expect(document.body.textContent).not.toContain('may not see a task that someone in another one ticked');
        (document.body.querySelectorAll('.channel-list label input')[1] as HTMLInputElement).click();
        await flushPromises();
        (document.body.querySelectorAll('.channel-list label input')[0] as HTMLInputElement).click();
        await flushPromises();
        save().click();
        await flushPromises();
        expect(relay.setChannels).toHaveBeenCalledWith('c1', ['Police', 'Old channel', 'FENZ']);
        expect(w.find('[role="status"]').text()).toContain('Only people in');
    });
    it('says the checklist was stopped when the server no longer has it', async () => {
        const relay = stubRelay();
        relay.checklist.mockRejectedValue(new RelayError(404, 'The checklist was not found on the TAK Server'));
        const w = await mountChecklist(relay);

        expect(w.text()).toContain('This checklist was stopped');
        await w.find('button.btn-primary').trigger('click');
        expect(nav.replace).toHaveBeenCalledWith({ name: 'home-menu-plugin-excheck' });
    });

    it('reads the checklist again on a timer and keeps what is shown when that fails', async () => {
        const relay = stubRelay();
        const w = await mountChecklist(relay);
        expect(relay.checklist).toHaveBeenCalledTimes(1);

        vi.advanceTimersByTime(20000);
        await flushPromises();
        expect(relay.checklist).toHaveBeenCalledTimes(2);

        relay.checklist.mockRejectedValue(new RelayError(0, 'The server could not be reached'));
        vi.advanceTimersByTime(20000);
        await flushPromises();
        expect(cards(w)).toHaveLength(5);
        expect(w.text()).toContain('Could not refresh');
    });

    it('stops reading when the page is closed', async () => {
        const relay = stubRelay();
        const w = await mountChecklist(relay);
        w.unmount();
        wrapper = undefined;

        vi.advanceTimersByTime(60000);
        await flushPromises();
        expect(relay.checklist).toHaveBeenCalledTimes(1);
    });

    it('reads the checklist when the TAK Server says it changed, once for a run of changes', async () => {
        const relay = stubRelay();
        await mountChecklist(relay);
        expect(relay.checklist).toHaveBeenCalledTimes(1);
        announce('c1');
        announce('c1');
        announce('c1');
        await vi.advanceTimersByTimeAsync(600);
        expect(relay.checklist).toHaveBeenCalledTimes(2);
    });
    it('does not read the checklist for a change of another checklist', async () => {
        const relay = stubRelay();
        await mountChecklist(relay);
        announce('other');
        await vi.advanceTimersByTimeAsync(600);
        expect(relay.checklist).toHaveBeenCalledTimes(1);
    });
    it('waits for its own save before it reads a change', async () => {
        const relay = stubRelay();
        let finish: () => void = () => undefined;
        relay.putTask.mockImplementation(() => new Promise((resolve) => { finish = () => resolve({ created: false }); }));
        const w = await mountChecklist(relay);
        await w.find('[aria-label="Mark Register residents complete"]').trigger('click');
        await flushPromises();
        announce('c1');
        await vi.advanceTimersByTimeAsync(2000);
        expect(relay.checklist).toHaveBeenCalledTimes(1);
        finish();
        await flushPromises();
        await vi.advanceTimersByTimeAsync(600);
        expect(relay.checklist).toHaveBeenCalledTimes(2);
    });
    it('stops listening when the page is closed', async () => {
        const relay = stubRelay();
        const w = await mountChecklist(relay);
        expect(pushes.listeners.size).toBe(1);
        w.unmount();
        wrapper = undefined;
        expect(pushes.listeners.size).toBe(0);
    });
    it('filters the tasks', async () => {
        const w = await mountChecklist(stubRelay());

        const pills = w.findAll('label').filter(l => /^(All|Open|Overdue|Done) \d/.test(l.text()));
        expect(pills.map(p => p.text())).toEqual(['All 5', 'Open 3', 'Overdue 2', 'Done 2']);

        await w.find(`#${pills[2].attributes('for')}`).trigger('click');
        expect(cards(w).map(c => c.text()).join(' ')).toContain('Register residents');
        expect(cards(w)).toHaveLength(2);
    });
});

describe('the checklists page, when the TAK Server says a checklist changed', () => {
    it('reads the progress of a checklist on the page', async () => {
        const relay = stubRelay();
        wrapper = mount(ChecklistsPage, { props: { api: stubApi(), relay } });
        await flushPromises();
        expect(relay.progress).toHaveBeenCalledTimes(1);
        announce('c1');
        await vi.advanceTimersByTimeAsync(600);
        expect(relay.progress).toHaveBeenCalledTimes(2);
        expect(relay.progress).toHaveBeenLastCalledWith('c1');
        expect(relay.active).toHaveBeenCalledTimes(1);
    });
    it('reads the list when the checklist is not on it', async () => {
        const relay = stubRelay();
        wrapper = mount(ChecklistsPage, { props: { api: stubApi(), relay } });
        await flushPromises();
        announce('started-in-atak');
        await vi.advanceTimersByTimeAsync(600);
        expect(relay.active).toHaveBeenCalledTimes(2);
    });
});
describe('the checklists page and the Data Syncs of a checklist', () => {
    it('shows the Data Syncs the checklist says it has now, not what the list of active checklists was behind on', async () => {
        const relay = stubRelay();
        relay.active.mockResolvedValue([{ ...checklist().details, missions: [] }]);
        relay.progress.mockResolvedValue({ uid: 'c1', name: '', total: 5, done: 2, overdue: 1, read: '2026-12-12T10:00:00.000Z', missions: ['Op Kauri'] });
        wrapper = mount(ChecklistsPage, { props: { api: stubApi(), relay } });
        await flushPromises();
        expect(wrapper.find('[data-test="item"]').text()).toContain('Op Kauri');
    });
});
describe('the Event of a checklist', () => {
    // A link only counts for a UID that looks like one
    const UID = '8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111';
    const FLOOD = { id: 'e1', name: 'Flood Waimakariri', active: true, metadata: { excheck: { checklists: [UID] } } };
    function withUid() {
        const list = checklist();
        list.details.uid = UID;
        nav.route.params = { uid: UID };
        return list;
    }
    it('is shown on the checklist in the list, and a checklist that is on no Event says so', async () => {
        const list = withUid();
        const relay = stubRelay(list);
        const other = { ...list.details, uid: '9e3a5d2f-8c1b-4a1f-8b63-1c2d5a7b2222', name: 'Heli brief', missions: [] };
        relay.active.mockResolvedValue([list.details, other]);
        relay.events.mockResolvedValue([FLOOD]);
        wrapper = mount(ChecklistsPage, { props: { api: stubApi(), relay } });
        await flushPromises();
        const items = wrapper.findAll('[data-test="item"]');
        expect(items[0].text()).toContain('Flood Waimakariri');
        expect(items[0].text()).not.toContain('Not on an Event');
        expect(items[1].text()).toContain('Not on an Event');
        // The badge opens the Event, not the checklist
        const badge = items[0].findAll('button').find(b => b.text().includes('Flood Waimakariri'));
        await badge?.trigger('click');
        expect(nav.push).toHaveBeenCalledWith('/event/e1');
        expect(nav.push).not.toHaveBeenCalledWith({ name: 'home-menu-plugin-excheck-view', params: { uid: UID } });
    });
    it('is not claimed for a checklist when the Events cannot be read, and the list is as it was', async () => {
        const relay = stubRelay();
        relay.events.mockRejectedValue(new Error('Validation Error GET /core/event'));
        wrapper = mount(ChecklistsPage, { props: { api: stubApi(), relay } });
        await flushPromises();
        expect(wrapper.text()).toContain('Waimakariri cordon');
        expect(wrapper.text()).toContain('2/5');
        expect(wrapper.text()).not.toContain('Not on an Event');
        expect(wrapper.text()).not.toContain('Validation Error');
    });
    it('is shown on the page of the checklist, and a checklist on no Event offers to link one', async () => {
        const relay = stubRelay(withUid());
        relay.events.mockResolvedValue([FLOOD]);
        const w = await mountChecklist(relay);
        expect(w.text()).toContain('Flood Waimakariri');
        expect(w.text()).not.toContain('Not on an Event');
        wrapper?.unmount();
        const bare = stubRelay(withUid());
        bare.events.mockResolvedValue([{ ...FLOOD, metadata: {} }]);
        const b = await mountChecklist(bare);
        expect(b.text()).toContain('Not on an Event');
        await b.findAll('button').find(x => x.text() === 'Not on an Event')?.trigger('click');
        await flushPromises();
        expect(document.body.textContent).toContain('Tick the Events that');
    });
});
describe('where a template is edited', () => {
    const asDesktop = (matches: boolean) => {
        Object.defineProperty(window, 'matchMedia', { configurable: true, writable: true, value: vi.fn(() => ({ matches })) });
    };
    // The click guard of the icon buttons of the host waits on a real timer
    beforeEach(() => { vi.useRealTimers(); });
    afterEach(() => {
        // jsdom has none, which is what a test of a page without a desktop is
        Reflect.deleteProperty(window, 'matchMedia');
        document.body.innerHTML = '';
    });
    const iconButton = (title: string) => document.body.querySelector<HTMLElement>(`[title="${title}"]`);
    it('opens the large editor of a desktop for a new template and for an existing one, and does not leave the list', async () => {
        asDesktop(true);
        const relay = Object.assign(stubRelay(), {
            template: vi.fn(async () => { const t = checklist(); t.details.name = 'Cordon'; return t; }),
            templateChannels: vi.fn(async () => ['Police']),
        });
        wrapper = mount(ChecklistsPage, { props: { api: stubApi(), relay }, attachTo: document.body });
        await flushPromises();
        iconButton('New Template')?.click();
        await flushPromises();
        expect(document.body.textContent).toContain('New template');
        expect(document.body.querySelector('.modal-xl')).not.toBeNull();
        expect(nav.push).not.toHaveBeenCalled();
        [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Cancel')?.click();
        await flushPromises();
        expect(document.body.querySelector('.modal-xl')).toBeNull();
        await wrapper.findAll('label').find(l => l.text().startsWith('Templates'))?.trigger('click');
        iconButton('Edit Template')?.click();
        await flushPromises();
        expect(document.body.textContent).toContain('Edit template');
        expect(relay.template).toHaveBeenCalledWith('tpl');
        expect(nav.push).not.toHaveBeenCalled();
    });
    it('goes to the page of the editor on a phone, as before', async () => {
        asDesktop(false);
        wrapper = mount(ChecklistsPage, { props: { api: stubApi(), relay: stubRelay() }, attachTo: document.body });
        await flushPromises();
        iconButton('New Template')?.click();
        await flushPromises();
        expect(nav.push).toHaveBeenCalledWith({ name: 'home-menu-plugin-excheck-template-new' });
        expect(document.body.querySelector('.modal-xl')).toBeNull();
        await wrapper.findAll('label').find(l => l.text().startsWith('Templates'))?.trigger('click');
        iconButton('Edit Template')?.click();
        expect(nav.push).toHaveBeenCalledWith({ name: 'home-menu-plugin-excheck-template', params: { uid: 'tpl' } });
    });
    it('reads the list again after the template is saved in the editor, which then closes', async () => {
        asDesktop(true);
        const relay = Object.assign(stubRelay(), { createTemplate: vi.fn(async () => 'new-uid'), deleteTemplate: vi.fn(async () => undefined) });
        wrapper = mount(ChecklistsPage, { props: { api: stubApi(), relay }, attachTo: document.body });
        await flushPromises();
        const before = relay.templates.mock.calls.length;
        iconButton('New Template')?.click();
        await flushPromises();
        const name = document.body.querySelector<HTMLInputElement>('.modal-xl input[type="text"]');
        if (!name) throw new Error('No name field');
        name.value = 'New one';
        name.dispatchEvent(new Event('input'));
        document.body.querySelectorAll<HTMLInputElement>('.channel-list input')[0].click();
        await flushPromises();
        await [...document.body.querySelectorAll('label')].find(l => l.textContent?.trim() === 'Tasks (1)')?.click();
        await flushPromises();
        const first = document.body.querySelector<HTMLInputElement>('.tasks-grid [data-cell="1-0"]');
        if (!first) throw new Error('No task cell');
        first.value = 'A task';
        first.dispatchEvent(new Event('input'));
        await flushPromises();
        [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Save template')?.click();
        await flushPromises();
        expect(relay.createTemplate).toHaveBeenCalledTimes(1);
        expect(relay.templates.mock.calls.length).toBeGreaterThan(before);
        expect(document.body.querySelector('.modal-xl')).toBeNull();
    });
});
describe('the order and the scope of the list of checklists', () => {
    const U1 = '8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111';
    const U2 = '9e3a5d2f-8c1b-4a1f-8b63-1c2d5a7b2222';
    const U3 = '0e88de25-8646-45d8-b11e-048ab90dd411';
    /** Three checklists, in the order the server gives them: none overdue, 3 overdue, 1 overdue. Only the third is on an Event */
    function three() {
        const base = checklist().details;
        const relay = stubRelay();
        relay.active.mockResolvedValue([{ ...base, uid: U1, name: 'Calm one' }, { ...base, uid: U2, name: 'Worst one' }, { ...base, uid: U3, name: 'Middle one' }]);
        const overdue: Record<string, number> = { [U1]: 0, [U2]: 3, [U3]: 1 };
        relay.progress.mockImplementation(async (uid: string) => ({ uid, name: '', total: 5, done: 1, overdue: overdue[uid], read: '2026-12-12T10:00:00.000Z', missions: [] }));
        relay.events.mockResolvedValue([{ id: 'e1', name: 'Flood', active: true, metadata: { excheck: { checklists: [U3] } } }]);
        return relay;
    }
    const names = (w: VueWrapper) => w.findAll('[data-test="item"]').map(i => i.text().split(/\d/)[0].trim());
    it('puts the checklists with the most overdue tasks first, and leaves the rest in the order of the server', async () => {
        wrapper = mount(ChecklistsPage, { props: { api: stubApi(), relay: three() } });
        await flushPromises();
        expect(names(wrapper)).toEqual(['Worst one', 'Middle one', 'Calm one']);
    });
    it('offers the overdue ones and the ones that are on no Event, with how many there are', async () => {
        wrapper = mount(ChecklistsPage, { props: { api: stubApi(), relay: three() } });
        await flushPromises();
        const pills = () => wrapper!.findAll('label').map(b => b.text()).filter(t => /^(All|Overdue|Not on an Event) \d/.test(t));
        expect(pills()).toEqual(['All 3', 'Overdue 2', 'Not on an Event 2']);
        await wrapper.findAll('label').find(b => b.text() === 'Overdue 2')?.trigger('click');
        expect(names(wrapper)).toEqual(['Worst one', 'Middle one']);
        await wrapper.findAll('label').find(b => b.text() === 'Not on an Event 2')?.trigger('click');
        expect(names(wrapper)).toEqual(['Worst one', 'Calm one']);
    });
    it('does not offer the ones that are on no Event when the Events could not be read, and keeps the text filter working with a scope', async () => {
        const relay = three();
        relay.events.mockRejectedValue(new Error('Gateway'));
        wrapper = mount(ChecklistsPage, { props: { api: stubApi(), relay } });
        await flushPromises();
        expect(wrapper.findAll('label').some(b => b.text().startsWith('Not on an Event'))).toBe(false);
        await wrapper.findAll('label').find(b => b.text() === 'Overdue 2')?.trigger('click');
        await wrapper.find('input[type="search"]').setValue('middle');
        expect(names(wrapper)).toEqual(['Middle one']);
    });
});
describe('the checklists page', () => {
    it('lists the active checklists with progress and opens one', async () => {
        const relay = stubRelay();
        wrapper = mount(ChecklistsPage, { props: { api: stubApi(), relay } });
        await flushPromises();

        const text = wrapper.text();
        expect(text).toContain('Waimakariri cordon');
        expect(text).toContain('2/5');
        expect(text).toContain('1 overdue');
        expect(text).toContain('Op Kauri');
        expect(text).toContain('Active (1)');
        expect(text).toContain('Templates (1)');

        await wrapper.find('[data-test="item"]').trigger('click');
        expect(nav.push).toHaveBeenCalledWith({ name: 'home-menu-plugin-excheck-view', params: { uid: 'c1' } });
    });

    it('shows the templates on their own tab', async () => {
        nav.route.query = { tab: 'templates' };
        wrapper = mount(ChecklistsPage, { props: { api: stubApi(), relay: stubRelay() } });
        await flushPromises();
        nav.route.query = {};

        expect(wrapper.text()).toContain('Cordon and Evacuation');
        expect(wrapper.text()).toContain('Start');
    });

    it('keeps the lists when one of the reads fails, and says why', async () => {
        const relay = stubRelay();
        relay.templates.mockRejectedValue(new RelayError(502, 'The TAK Server could not complete the list of templates'));
        wrapper = mount(ChecklistsPage, { props: { api: stubApi(), relay } });
        await flushPromises();

        expect(wrapper.text()).toContain('The TAK Server could not complete the list of templates');
    });
});
