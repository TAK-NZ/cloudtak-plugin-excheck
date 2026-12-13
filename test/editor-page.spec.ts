import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import { defineComponent, h } from 'vue';

const nav = vi.hoisted(() => ({
    push: vi.fn(),
    route: { params: {} as Record<string, string>, query: {} as Record<string, string> },
}));

vi.mock('vue-router', () => ({
    useRoute: () => nav.route,
    useRouter: () => ({ push: nav.push, replace: vi.fn(), back: vi.fn() }),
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
            return () => h('div', { 'data-test': 'menu', 'data-name': props.name }, [slots.buttons?.(), slots.default?.(), slots.footer?.()]);
        },
    }),
}));

import TemplateEditorPage from '../lib/TemplateEditorPage.vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import type ExCheckRelay from '../lib/relay.ts';
import type { Checklist } from '../lib/types.ts';
import { checklist } from './fixtures.ts';

type Relay = { [K in 'template' | 'createTemplate' | 'deleteTemplate' | 'templateChannels']: ReturnType<typeof vi.fn> };

function stubRelay(): Relay & ExCheckRelay {
    const relay: Relay = {
        template: vi.fn(async () => {
            const list: Checklist = checklist();
            list.details.uid = 'old-template';
            list.details.name = 'Cordon and Evacuation';
            return list;
        }),
        createTemplate: vi.fn(async () => 'new-template'),
        deleteTemplate: vi.fn(async () => undefined),
        // Where the original was stored, which the editor asks for when editing
        templateChannels: vi.fn(async () => ['FENZ']),
    };
    return relay as Relay & ExCheckRelay;
}

let wrapper: VueWrapper | undefined;

beforeEach(() => {
    nav.push.mockClear();
    nav.route.params = {};
});

afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
});

const api = { packages: { channels: async () => ['Police', 'FENZ'] } } as unknown as PluginAPI;

/** Mounted with the first channel chosen, which a template needs, unless the test is about not choosing one */
async function mountEditor(relay: ExCheckRelay, choose = true): Promise<VueWrapper> {
    wrapper = mount(TemplateEditorPage, { props: { api, relay } });
    await flushPromises();
    if (choose) await wrapper.find('.channel-list input').setValue(true);
    return wrapper;
}

const button = (w: VueWrapper, text: string) => {
    const found = w.findAll('button').find(b => b.text() === text);
    if (!found) throw new Error(`No button "${text}"`);
    return found;
};

const rows = (w: VueWrapper) => w.findAll('.row-item');
const columns = (w: VueWrapper) => w.findAll('.column');

describe('a new template', () => {
    it('starts with the usual columns, a phase and an empty task', async () => {
        const relay = stubRelay();
        const w = await mountEditor(relay);
        expect(w.find('[data-test="menu"]').attributes('data-name')).toBe('New Template');
        expect(columns(w)).toHaveLength(3);
        expect(rows(w)).toHaveLength(2);
        expect(relay.template).not.toHaveBeenCalled();
        expect(w.text()).not.toContain('Replace the original');
    });

    it('says what is missing and saves nothing until it can be saved', async () => {
        const relay = stubRelay();
        const w = await mountEditor(relay);
        expect(w.find('[role="alert"]').exists()).toBe(false);
        await button(w, 'Save template').trigger('click');
        await flushPromises();
        expect(w.find('[role="alert"]').text()).toContain('The template needs a name.');
        expect(relay.createTemplate).not.toHaveBeenCalled();
    });

    it('saves the template and returns to the templates', async () => {
        const relay = stubRelay();
        const w = await mountEditor(relay);
        await w.find('input[maxlength="200"]').setValue('Cordon');
        const task = rows(w)[1].findAll('input')[0];
        await task.setValue('Close the bridge');
        await button(w, 'Save template').trigger('click');
        await flushPromises();
        expect(relay.createTemplate).toHaveBeenCalledTimes(1);
        const saved = relay.createTemplate.mock.calls[0][0] as Checklist;
        expect(saved.details.name).toBe('Cordon');
        expect(saved.tasks.map(t => [t.lineBreak, t.values[0]])).toEqual([[true, 'Phase 1'], [false, 'Close the bridge']]);
        // Only the channel that was chosen can see it
        expect(relay.createTemplate.mock.calls[0][1]).toEqual(['Police']);
        expect(relay.deleteTemplate).not.toHaveBeenCalled();
        expect(nav.push).toHaveBeenCalledWith({ name: 'home-menu-plugin-excheck', query: { tab: 'templates' } });
    });

    it('needs a channel, and a name and description that the TAK Server upload takes', async () => {
        const relay = stubRelay();
        const w = await mountEditor(relay, false);
        expect(w.findAll('.channel-list label').map(l => l.text())).toEqual(['Police', 'FENZ']);
        await w.find('input[maxlength="200"]').setValue("Bob's cordon");
        await rows(w)[1].findAll('input')[0].setValue('Close the bridge');
        await button(w, 'Save template').trigger('click');
        await flushPromises();
        expect(w.find('[role="alert"]').text()).toContain('Choose at least one channel');
        expect(w.find('[role="alert"]').text()).toContain('The name has a character');
        expect(relay.createTemplate).not.toHaveBeenCalled();
        await w.find('.channel-list input').setValue(true);
        await w.find('input[maxlength="200"]').setValue('Cordon');
        await button(w, 'Save template').trigger('click');
        await flushPromises();
        expect(relay.createTemplate).toHaveBeenCalledTimes(1);
    });

    it('adds, moves and deletes columns, tasks and phases', async () => {
        const w = await mountEditor(stubRelay());
        await button(w, 'Add column').trigger('click');
        expect(columns(w)).toHaveLength(4);
        expect(rows(w)[1].findAll('input')).toHaveLength(4);

        await button(w, 'Task').trigger('click');
        await button(w, 'Phase').trigger('click');
        expect(rows(w)).toHaveLength(4);
        expect(rows(w)[3].classes()).toContain('bg-blue-lt');

        await rows(w)[3].find('[title="Delete phase"]').trigger('click');
        expect(rows(w)).toHaveLength(3);

        await rows(w)[1].findAll('button').find(b => b.text() === 'Insert a phase below')?.trigger('click');
        expect(rows(w)).toHaveLength(4);
        expect(rows(w)[2].classes()).toContain('bg-blue-lt');

        await rows(w)[2].find('[title="Move phase up"]').trigger('click');
        expect(rows(w)[1].classes()).toContain('bg-blue-lt');

        // The first column cannot be removed
        expect(columns(w)[0].find('[title="Remove column"]').attributes('aria-disabled')).toBe('true');
        await columns(w)[3].find('[title="Remove column"]').trigger('click');
        expect(columns(w)).toHaveLength(3);
    });

    it('asks for the choices of a list column', async () => {
        const w = await mountEditor(stubRelay());
        expect(w.find('textarea').exists()).toBe(false);
        await columns(w)[1].find('select').setValue('List');
        const choices = columns(w)[1].find('textarea');
        await choices.setValue('Police\nNZTA');
        expect(rows(w)[1].find('select').findAll('option').map(o => o.text())).toEqual(['None', 'Police', 'NZTA']);
    });

    it('stays on the page when the save fails', async () => {
        const relay = stubRelay();
        relay.createTemplate.mockRejectedValue(new Error('The TAK Server is not available'));
        const w = await mountEditor(relay);
        await w.find('input[maxlength="200"]').setValue('Cordon');
        await rows(w)[1].findAll('input')[0].setValue('Close the bridge');
        await button(w, 'Save template').trigger('click');
        await flushPromises();
        expect(w.text()).toContain('The TAK Server is not available');
        expect(nav.push).not.toHaveBeenCalled();
        expect(button(w, 'Save template').attributes('disabled')).toBeUndefined();
    });
});

describe('an existing template', () => {
    beforeEach(() => {
        nav.route.params = { uid: 'old-template' };
    });

    it('loads the template with its tasks in order', async () => {
        const relay = stubRelay();
        const w = await mountEditor(relay);
        expect(relay.template).toHaveBeenCalledWith('old-template');
        expect(w.find('[data-test="menu"]').attributes('data-name')).toBe('Edit Template');
        expect(rows(w)).toHaveLength(7);
        expect((w.find('input[maxlength="200"]').element as HTMLInputElement).value).toBe('Cordon and Evacuation');
    });

    it('starts with the channels the original was stored in, and saves the new template in them', async () => {
        const relay = stubRelay();
        const w = await mountEditor(relay, false);
        expect(relay.templateChannels).toHaveBeenCalledWith('old-template');
        const boxes = w.findAll('.channel-list input').map(b => (b.element as HTMLInputElement).checked);
        // The channels offered are Police and FENZ, and the original is in FENZ only
        expect(boxes).toEqual([false, true]);
        expect(w.text()).toContain('These are the channels of the original.');
        await button(w, 'Save template').trigger('click');
        await flushPromises();
        expect(relay.createTemplate.mock.calls[0][1]).toEqual(['FENZ']);
    });
    it('says so when the channels of the original are not known, and makes the user choose', async () => {
        const relay = stubRelay();
        relay.templateChannels.mockResolvedValue(undefined);
        const w = await mountEditor(relay, false);
        expect(w.findAll('.channel-list input').every(b => !(b.element as HTMLInputElement).checked)).toBe(true);
        expect(w.text()).toContain('The channels of the original are not known');
        await button(w, 'Save template').trigger('click');
        await flushPromises();
        expect(relay.createTemplate).not.toHaveBeenCalled();
    });
    it('leaves out a channel of the original that the user cannot write to, and says so', async () => {
        const relay = stubRelay();
        relay.templateChannels.mockResolvedValue(['FENZ', 'Defence']);
        const w = await mountEditor(relay, false);
        expect(w.text()).toContain('The original is also in Defence');
        await button(w, 'Save template').trigger('click');
        await flushPromises();
        expect(relay.createTemplate.mock.calls[0][1]).toEqual(['FENZ']);
    });
    it('still opens when the channels of the original cannot be asked for', async () => {
        const relay = stubRelay();
        relay.templateChannels.mockRejectedValue(new Error('Gateway'));
        const w = await mountEditor(relay, false);
        expect(rows(w)).toHaveLength(7);
        expect(w.text()).toContain('The channels of the original are not known');
    });
    it('shows the error when it cannot be read', async () => {
        const relay = stubRelay();
        relay.template.mockRejectedValue(new Error('Not found'));
        const w = await mountEditor(relay, false);
        expect(w.text()).toContain('Not found');
        expect(rows(w)).toHaveLength(0);
    });

    it('replaces the original once the new template is saved', async () => {
        const relay = stubRelay();
        const w = await mountEditor(relay);
        await button(w, 'Save template').trigger('click');
        await flushPromises();
        expect(relay.createTemplate).toHaveBeenCalledTimes(1);
        expect(relay.deleteTemplate).toHaveBeenCalledWith('old-template');
        expect(relay.createTemplate.mock.invocationCallOrder[0]).toBeLessThan(relay.deleteTemplate.mock.invocationCallOrder[0]);
        expect(nav.push).toHaveBeenCalled();
    });

    it('keeps the original when asked to', async () => {
        const relay = stubRelay();
        const w = await mountEditor(relay);
        const box = w.findAll('input[type="checkbox"]').at(-1);
        await box?.setValue(false);
        await button(w, 'Save template').trigger('click');
        await flushPromises();
        expect(relay.createTemplate).toHaveBeenCalledTimes(1);
        expect(relay.deleteTemplate).not.toHaveBeenCalled();
    });

    it('does not save twice when the original cannot be deleted', async () => {
        const relay = stubRelay();
        relay.deleteTemplate.mockRejectedValue(new Error('Forbidden'));
        const w = await mountEditor(relay);
        await button(w, 'Save template').trigger('click');
        await flushPromises();
        expect(w.text()).toContain('The new template was saved, but the original could not be deleted: Forbidden');
        expect(nav.push).not.toHaveBeenCalled();
        expect(button(w, 'Save template').attributes('disabled')).toBeDefined();
        expect(button(w, 'Close')).toBeDefined();
        await button(w, 'Save template').trigger('click');
        expect(relay.createTemplate).toHaveBeenCalledTimes(1);
    });
});
