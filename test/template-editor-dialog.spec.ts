import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import type { PluginAPI } from '@tak-ps/cloudtak';
import TemplateEditorDialog from '../lib/TemplateEditorDialog.vue';
import type ExCheckRelay from '../lib/relay.ts';
import type { Checklist, ChecklistTask } from '../lib/types.ts';
import { checklist } from './fixtures.ts';
const api = { packages: { channels: async () => ['Police', 'FENZ'] } } as unknown as PluginAPI;
function stubRelay() {
    return {
        template: vi.fn(async () => {
            const list: Checklist = checklist();
            list.details.name = 'Cordon and Evacuation';
            return list;
        }),
        templateChannels: vi.fn(async () => ['FENZ']),
        createTemplate: vi.fn(async (...args: [Checklist, string[]?]) => {
            void args;
            return 'new-template';
        }),
        deleteTemplate: vi.fn(async (...args: [string]) => {
            void args;
        }),
    };
}
let wrapper: VueWrapper | undefined;
afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
    document.body.innerHTML = '';
});
async function open(uid = '', relay = stubRelay()) {
    wrapper = mount(TemplateEditorDialog, { props: { api, relay: relay as unknown as ExCheckRelay, uid }, attachTo: document.body });
    await flushPromises();
    return relay;
}
const labelButton = (text: string) => [...document.body.querySelectorAll('label')].find(l => l.textContent?.trim() === text);
async function tab(name: string) {
    labelButton(name)?.click();
    await flushPromises();
}
const button = (text: string) => [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === text);
const cell = (row: number, column: number) => document.body.querySelector<HTMLInputElement>(`.tasks-grid [data-cell="${row}-${column}"]`);
async function type(el: HTMLInputElement | null, value: string) {
    if (!el) throw new Error('No such cell');
    el.value = value;
    el.dispatchEvent(new Event('input'));
    await flushPromises();
}
const savedTemplate = (relay: ReturnType<typeof stubRelay>) => relay.createTemplate.mock.calls[0][0];
describe('a new template, in the large editor of a desktop', () => {
    it('starts with the usual columns, a phase and an empty task, in the tabs Details, Columns, Tasks and Preview', async () => {
        await open();
        expect(document.body.textContent).toContain('New template');
        for (const name of ['Details', 'Columns (3)', 'Tasks (1)', 'Preview']) expect(labelButton(name), name).toBeDefined();
        expect(document.body.querySelector('.modal-xl')).not.toBeNull();
    });
    it('says what is missing and saves nothing until it can be saved', async () => {
        const relay = await open();
        button('Save template')?.click();
        await flushPromises();
        expect(document.body.textContent).toContain('The template cannot be saved yet');
        expect(document.body.textContent).toContain('The template needs a name.');
        expect(document.body.textContent).toContain('Choose at least one channel');
        expect(relay.createTemplate).not.toHaveBeenCalled();
    });
    it('saves what was typed into the details and the grid, in the channels that were ticked, and says it is saved', async () => {
        const relay = await open();
        const name = document.body.querySelector<HTMLInputElement>('input[type="text"]');
        await type(name, 'Welfare centre');
        document.body.querySelectorAll<HTMLInputElement>('.channel-list input')[1].click();
        await tab('Tasks (1)');
        await type(cell(1, 0), 'Open the doors');
        await type(cell(1, 1), 'Welfare');
        await type(cell(1, 2), '00:30');
        button('Save template')?.click();
        await flushPromises();
        const sent = savedTemplate(relay);
        expect(sent.details.name).toBe('Welfare centre');
        expect(sent.tasks.map((t: ChecklistTask) => t.values[0])).toEqual(['Phase 1', 'Open the doors']);
        expect(sent.tasks[1].values).toEqual(['Open the doors', 'Welfare', '00:30']);
        expect(sent.tasks[0].lineBreak).toBe(true);
        expect(relay.createTemplate.mock.calls[0][1]).toEqual(['FENZ']);
        expect(wrapper?.emitted('saved')).toHaveLength(1);
        expect(relay.deleteTemplate).not.toHaveBeenCalled();
    });
});
describe('the grid of tasks', () => {
    it('goes to the cell below on Enter, adds a task from the last row, and goes up on Shift and Enter', async () => {
        await open();
        await tab('Tasks (1)');
        cell(1, 0)?.focus();
        cell(1, 0)?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        await flushPromises();
        expect(document.querySelectorAll('.tasks-grid .row-item')).toHaveLength(3);
        expect(document.activeElement).toBe(cell(2, 0));
        cell(2, 0)?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', shiftKey: true, bubbles: true }));
        await flushPromises();
        expect(document.activeElement).toBe(cell(1, 0));
        expect(document.querySelectorAll('.tasks-grid .row-item')).toHaveLength(3);
    });
    it('puts cells pasted from a spreadsheet into the tasks from the cell they were pasted in, and leaves a plain paste alone', async () => {
        const relay = await open();
        await type(document.body.querySelector<HTMLInputElement>('input[type="text"]'), 'Pasted');
        document.body.querySelectorAll<HTMLInputElement>('.channel-list input')[0].click();
        await tab('Tasks (1)');
        const paste = (el: HTMLElement, text: string) => {
            const event = new Event('paste', { bubbles: true, cancelable: true }) as Event & { clipboardData: { getData: () => string } };
            event.clipboardData = { getData: () => text };
            el.dispatchEvent(event);
            return event;
        };
        const plain = paste(cell(1, 0) as HTMLElement, 'just some text');
        expect(plain.defaultPrevented).toBe(false);
        const block = paste(cell(1, 0) as HTMLElement, 'Close the bridge\tPolice\t00:15\nSet up signs\tNZTA\t00:30\n');
        expect(block.defaultPrevented).toBe(true);
        await flushPromises();
        expect(document.querySelectorAll('.tasks-grid .row-item')).toHaveLength(3);
        button('Save template')?.click();
        await flushPromises();
        expect(savedTemplate(relay).tasks.map((t: ChecklistTask) => t.values)).toEqual([
            ['Phase 1', '', ''],
            ['Close the bridge', 'Police', '00:15'],
            ['Set up signs', 'NZTA', '00:30'],
        ]);
    });
    it('duplicates, moves and deletes a task, and adds a phase at the end', async () => {
        await open();
        await tab('Tasks (1)');
        await type(cell(1, 0), 'First');
        const title = (text: string) => [...document.body.querySelectorAll<HTMLElement>('.tasks-grid [role="button"]')].find(b => b.getAttribute('title') === text);
        title('Duplicate the task')?.click();
        await flushPromises();
        expect(cell(2, 0)?.value).toBe('First');
        await type(cell(2, 0), 'Second');
        // The second task moves above the first
        [...document.body.querySelectorAll<HTMLElement>('.tasks-grid [title="Move task up"]')][1].click();
        await flushPromises();
        expect([cell(1, 0)?.value, cell(2, 0)?.value]).toEqual(['Second', 'First']);
        button('Phase')?.click();
        await flushPromises();
        expect(document.querySelectorAll('.tasks-grid .phase-row')).toHaveLength(2);
        const rowsBefore = document.querySelectorAll('.tasks-grid .row-item').length;
        title('Delete the task')?.click();
        await flushPromises();
        expect(document.querySelectorAll('.tasks-grid .row-item').length).toBe(rowsBefore - 1);
    });
});
describe('the columns', () => {
    it('adds a column that every task then has, and a list column asks for its choices', async () => {
        const relay = await open();
        await type(document.body.querySelector<HTMLInputElement>('input[type="text"]'), 'Columns');
        document.body.querySelectorAll<HTMLInputElement>('.channel-list input')[0].click();
        await tab('Columns (3)');
        button('Add column')?.click();
        await flushPromises();
        expect(labelButton('Columns (4)')).toBeDefined();
        const types = document.body.querySelectorAll<HTMLSelectElement>('.columns-table select');
        types[3].value = 'List';
        types[3].dispatchEvent(new Event('change'));
        await flushPromises();
        const choices = document.body.querySelector<HTMLTextAreaElement>('.columns-table textarea');
        await type(choices as unknown as HTMLInputElement, 'Yes\nNo');
        await tab('Tasks (1)');
        await type(cell(1, 0), 'A task');
        expect(document.body.querySelectorAll('.tasks-grid select').length).toBeGreaterThan(0);
        button('Save template')?.click();
        await flushPromises();
        expect(savedTemplate(relay).columns).toHaveLength(4);
        expect(savedTemplate(relay).columns[3]).toMatchObject({ type: 'List', items: ['Yes', 'No'] });
    });
    it('cannot remove or move the first column, which holds the text of the tasks', async () => {
        await open();
        await tab('Columns (3)');
        const remove = [...document.body.querySelectorAll<HTMLElement>('.columns-table [title="Remove column"]')];
        expect(remove[0].getAttribute('aria-disabled')).toBe('true');
        expect(remove[1].getAttribute('aria-disabled')).toBeNull();
    });
});
describe('an existing template', () => {
    it('begins with its tasks and the channels it was stored in, and replaces the original when it is saved', async () => {
        const relay = await open('old-template');
        expect(document.body.textContent).toContain('Edit template');
        expect(document.body.textContent).toContain('Cordon and Evacuation');
        expect(document.body.textContent).toContain('These are the channels of the original.');
        expect(labelButton('Tasks (5)')).toBeDefined();
        expect(document.querySelectorAll('.tasks-grid .row-item').length).toBe(7);
        button('Save template')?.click();
        await flushPromises();
        expect(relay.createTemplate.mock.calls[0][1]).toEqual(['FENZ']);
        expect(relay.deleteTemplate).toHaveBeenCalledWith('old-template');
        expect(relay.createTemplate.mock.invocationCallOrder[0]).toBeLessThan(relay.deleteTemplate.mock.invocationCallOrder[0]);
    });
    it('keeps the original when asked to', async () => {
        const relay = await open('old-template');
        const box = [...document.body.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].find(b => b.closest('label')?.textContent?.includes('Replace the original'));
        box?.click();
        await flushPromises();
        button('Save template')?.click();
        await flushPromises();
        expect(relay.createTemplate).toHaveBeenCalledTimes(1);
        expect(relay.deleteTemplate).not.toHaveBeenCalled();
    });
    it('shows the error and stays open when the template cannot be read', async () => {
        const relay = stubRelay();
        relay.template.mockRejectedValue(new Error('Not found'));
        await open('gone', relay);
        expect(document.body.textContent).toContain('Not found');
        expect(button('Save template')?.disabled).toBe(true);
    });
});
describe('closing the editor', () => {
    it('closes at once when nothing was changed', async () => {
        await open();
        button('Cancel')?.click();
        await flushPromises();
        expect(wrapper?.emitted('close')).toHaveLength(1);
    });
    it('asks first when something was changed, and keeps editing or discards', async () => {
        await open();
        await type(document.body.querySelector<HTMLInputElement>('input[type="text"]'), 'Half done');
        button('Cancel')?.click();
        await flushPromises();
        expect(document.body.textContent).toContain('Close without saving the changes?');
        expect(wrapper?.emitted('close')).toBeUndefined();
        button('Keep editing')?.click();
        await flushPromises();
        expect(document.body.textContent).not.toContain('Close without saving the changes?');
        document.body.querySelector<HTMLButtonElement>('button.btn-close')?.click();
        await flushPromises();
        button('Discard the changes')?.click();
        expect(wrapper?.emitted('close')).toHaveLength(1);
    });
    it('does not ask once the template is saved, as nothing is lost then', async () => {
        const relay = await open();
        await type(document.body.querySelector<HTMLInputElement>('input[type="text"]'), 'Saved');
        document.body.querySelectorAll<HTMLInputElement>('.channel-list input')[0].click();
        await tab('Tasks (1)');
        await type(cell(1, 0), 'A task');
        button('Save template')?.click();
        await flushPromises();
        expect(relay.createTemplate).toHaveBeenCalledTimes(1);
        document.body.querySelector<HTMLButtonElement>('button.btn-close')?.click();
        await flushPromises();
        expect(document.body.textContent).not.toContain('Close without saving the changes?');
        expect(wrapper?.emitted('close')).toHaveLength(1);
    });
});
describe('the preview', () => {
    it('draws the tasks as a running checklist would, and says how many it leaves out', async () => {
        await open();
        await tab('Tasks (1)');
        const grid = document.body.querySelector<HTMLInputElement>('.tasks-grid [data-cell="1-0"]');
        const paste = new Event('paste', { bubbles: true, cancelable: true }) as Event & { clipboardData: { getData: () => string } };
        paste.clipboardData = { getData: () => Array.from({ length: 40 }, (_, i) => `Task number ${i + 1}\tPolice\t00:10`).join('\n') };
        grid?.dispatchEvent(paste);
        await flushPromises();
        await tab('Preview');
        expect(document.body.textContent).toContain('Task number 1');
        expect(document.body.textContent).toContain('And 10 more.');
        expect(document.body.querySelectorAll('.task').length).toBe(30);
    });
});
