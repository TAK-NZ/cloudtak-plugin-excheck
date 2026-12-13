import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import type { PluginAPI } from '@tak-ps/cloudtak';
const nav = vi.hoisted(() => ({ push: vi.fn(), hasRoute: vi.fn(() => false) }));
vi.mock('vue-router', () => ({
    useRoute: () => ({ params: {}, query: {} }),
    useRouter: () => ({ push: nav.push, replace: vi.fn(), back: vi.fn(), hasRoute: nav.hasRoute, resolve: () => ({ matched: [] }) }),
}));
vi.mock('../lib/host.ts', () => ({
    host: { origin: () => 'https://cot.test', token: async () => 'tok', fetch: vi.fn() },
    saveBlob: vi.fn(),
}));
import ChecklistDialog from '../lib/ChecklistDialog.vue';
import EventTab from '../lib/EventTab.vue';
import { RelayError } from '../lib/relay.ts';
import type ExCheckRelay from '../lib/relay.ts';
import type { Checklist, ChecklistTask } from '../lib/types.ts';
import { checklist } from './fixtures.ts';
const UID = '8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111';
const api = {
    missions: {
        subscribed: () => ({ subscribe: (fn: (list: unknown[]) => void) => { fn([]); return { unsubscribe: () => undefined }; } }),
        changes: () => ({ subscribe: () => ({ unsubscribe: () => undefined }) }),
    },
    profile: { get: async () => 'SAM' },
    packages: { channels: async () => ['Police'] },
} as unknown as PluginAPI;
function stubRelay(list: Checklist = checklist()) {
    list.details.uid = UID;
    return {
        checklist: vi.fn(async () => structuredClone(list)),
        task: vi.fn(async (_c: string, uid: string) => structuredClone(list.tasks.find(t => t.uid === uid) as ChecklistTask)),
        putTask: vi.fn(async () => ({ created: false })),
        events: vi.fn(async () => []),
        active: vi.fn(async () => [list.details]),
        templates: vi.fn(async () => [{ uid: 'tpl', name: 'T', description: '', creator: 'x', created: '2026-12-01T10:00:00.000Z' }]),
        progress: vi.fn(async () => ({ uid: UID, name: list.details.name, total: 5, done: 2, overdue: 1, read: '2026-12-12T10:00:00.000Z', missions: [] })),
        eventMetadata: vi.fn(async () => ({ excheck: { checklists: [UID] } })),
        setEventMetadata: vi.fn(),
        dataSync: vi.fn(),
    };
}
let wrapper: VueWrapper | undefined;
beforeEach(() => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(new Date('2026-12-12T10:30:00.000Z'));
    nav.push.mockClear();
    nav.hasRoute.mockReturnValue(false);
});
afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.body.innerHTML = '';
    vi.useRealTimers();
});
const dialog = (relay: unknown) => mount(ChecklistDialog, { props: { api, relay: relay as ExCheckRelay, uid: UID }, attachTo: document.body });
const text = () => document.body.textContent ?? '';
describe('the checklist in a wide dialog', () => {
    it('shows the name, the progress and the tasks of the checklist, in a wide layout', async () => {
        wrapper = dialog(stubRelay());
        await flushPromises();
        expect(text()).toContain('Waimakariri cordon');
        expect(text()).toContain('2/5');
        expect(text()).toContain('Phase 1');
        expect(document.body.querySelectorAll('.task')).toHaveLength(5);
        expect(document.body.querySelector('.modal-xl')).not.toBeNull();
    });
    it('does not show the Events of the checklist, as the Event is where it is drawn', async () => {
        const relay = stubRelay();
        relay.events.mockResolvedValue([{ id: 'e1', name: 'Flood Waimakariri', active: true, metadata: { excheck: { checklists: [UID] } } }] as never);
        wrapper = dialog(relay);
        await flushPromises();
        expect(text()).not.toContain('Flood Waimakariri');
        expect(text()).not.toContain('Not on an Event');
    });
    it('ticks a task: the task is read first and then the whole task is sent, as on the page of the checklist', async () => {
        const relay = stubRelay();
        wrapper = dialog(relay);
        await flushPromises();
        const open = [...document.body.querySelectorAll<HTMLButtonElement>('.task button[title="Mark complete"]')][0];
        open.click();
        await flushPromises();
        expect(relay.task).toHaveBeenCalledTimes(1);
        expect(relay.putTask).toHaveBeenCalledTimes(1);
        const sent = (relay.putTask.mock.calls[0] as unknown as [string, ChecklistTask])[1];
        expect(sent.status).toMatch(/^Complete/);
        expect(sent.completeBy).toBe('SAM');
        expect(relay.task.mock.invocationCallOrder[0]).toBeLessThan(relay.putTask.mock.invocationCallOrder[0]);
    });
    it('edits the notes and the values of a task, with the fields laid out in columns', async () => {
        const relay = stubRelay();
        wrapper = dialog(relay);
        await flushPromises();
        const first = document.body.querySelector<HTMLElement>('.task [role="button"]');
        first?.click();
        await flushPromises();
        expect(document.body.querySelector('.edit-grid')).not.toBeNull();
        const notes = document.body.querySelector<HTMLTextAreaElement>('textarea');
        if (!notes) throw new Error('No notes field');
        notes.value = 'Road is closed';
        notes.dispatchEvent(new Event('input'));
        await flushPromises();
        [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Save changes')?.click();
        await flushPromises();
        expect((relay.putTask.mock.calls[0] as unknown as [string, ChecklistTask])[1].notes).toBe('Road is closed');
    });
    it('does not save over a change that someone else made, and says so', async () => {
        const relay = stubRelay();
        relay.task.mockImplementation(async (_c: string, uid: string) => {
            const list = checklist();
            const other = structuredClone(list.tasks.find(t => t.uid === uid) as ChecklistTask);
            other.notes = 'Someone else was here';
            return other;
        });
        wrapper = dialog(relay);
        await flushPromises();
        document.body.querySelector<HTMLButtonElement>('.task button[title="Mark complete"]')?.click();
        await flushPromises();
        expect(relay.putTask).not.toHaveBeenCalled();
        expect(text()).toContain('was changed by someone else');
    });
    it('has no link to the app, which the board cannot reach, and closes with the X', async () => {
        wrapper = dialog(stubRelay());
        await flushPromises();
        expect(document.body.querySelector('a[target="_blank"]')).toBeNull();
        expect(document.body.textContent).not.toContain('Open in the app');
        document.body.querySelector<HTMLButtonElement>('button.btn-close')?.click();
        expect(wrapper.emitted('close')).toHaveLength(1);
    });
    it('says the checklist was stopped, and the button closes the dialog', async () => {
        const relay = stubRelay();
        relay.checklist.mockRejectedValue(new RelayError(404, 'The checklist was not found on the TAK Server'));
        wrapper = dialog(relay);
        await flushPromises();
        expect(text()).toContain('This checklist was stopped');
        [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Close')?.click();
        expect(wrapper.emitted('close')).toHaveLength(1);
    });
});
describe('a checklist of an Event on the Event Board page', () => {
    const event = { id: 'e1', name: 'Waimakariri flooding', active: true, metadata: { excheck: { checklists: [UID] } }, editable: true };
    it('opens in the dialog, not in a new tab, and the Event is told to read itself again when the dialog is closed', async () => {
        const open = vi.spyOn(window, 'open').mockImplementation(() => null);
        const refresh = vi.fn();
        wrapper = mount(EventTab, { props: { api, relay: stubRelay() as unknown as ExCheckRelay, event, refresh }, attachTo: document.body });
        await flushPromises();
        const row = document.body.querySelector<HTMLElement>('.checklist');
        row?.click();
        await flushPromises();
        expect(document.body.querySelector('.modal-xl')).not.toBeNull();
        expect(open).not.toHaveBeenCalled();
        expect(nav.push).not.toHaveBeenCalled();
        document.body.querySelector<HTMLButtonElement>('.modal-xl button.btn-close, button.btn-close')?.click();
        await flushPromises();
        expect(document.body.querySelector('.modal-xl')).toBeNull();
        expect(refresh).toHaveBeenCalled();
        open.mockRestore();
    });
    it('goes to the page of the checklist where the app has one', async () => {
        nav.hasRoute.mockReturnValue(true);
        wrapper = mount(EventTab, { props: { api, relay: stubRelay() as unknown as ExCheckRelay, event }, attachTo: document.body });
        await flushPromises();
        document.body.querySelector<HTMLElement>('.checklist')?.click();
        await flushPromises();
        expect(nav.push).toHaveBeenCalledWith({ name: 'home-menu-plugin-excheck-view', params: { uid: UID } });
        expect(document.body.querySelector('.modal-xl')).toBeNull();
    });
});
