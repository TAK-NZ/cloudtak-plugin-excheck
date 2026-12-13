import { beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';

import SaveTemplateDialog from '../lib/SaveTemplateDialog.vue';
import type ExCheckRelay from '../lib/relay.ts';
import { checklist } from './fixtures.ts';

function stubRelay(own: string[] | Error = ['Police', 'Old channel']) {
    return {
        channels: vi.fn(async () => {
            if (own instanceof Error) throw own;
            return own;
        }),
        createTemplate: vi.fn(async () => 'new-template'),
    } as unknown as ExCheckRelay & { channels: ReturnType<typeof vi.fn>; createTemplate: ReturnType<typeof vi.fn> };
}

describe('saving a checklist as a template', () => {
    beforeEach(() => {
        document.body.innerHTML = '';
    });

    it('begins with the channels of the checklist the user can choose from, and saves the template in them', async () => {
        const relay = stubRelay();
        const w = mount(SaveTemplateDialog, { props: { relay, checklist: checklist(), channels: ['Police', 'FENZ'] }, attachTo: document.body });
        await flushPromises();
        const boxes = [...document.body.querySelectorAll('.channel-list label')].map(l => [l.textContent?.trim(), (l.querySelector('input') as HTMLInputElement).checked]);
        // The one the checklist has that the user is not in any more is not offered
        expect(boxes).toEqual([['Police', true], ['FENZ', false]]);
        expect(relay.channels).toHaveBeenCalledWith('c1');
        const save = [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Save template') as HTMLButtonElement;
        save.click();
        await flushPromises();
        expect(relay.createTemplate).toHaveBeenCalledTimes(1);
        expect(relay.createTemplate.mock.calls[0][1]).toEqual(['Police']);
        expect(w.emitted('saved')).toHaveLength(1);
        w.unmount();
    });

    it('cannot be saved without a channel, which the user then chooses', async () => {
        const w = mount(SaveTemplateDialog, { props: { relay: stubRelay(new Error('down')), checklist: checklist(), channels: ['Police', 'FENZ'] }, attachTo: document.body });
        await flushPromises();
        const save = () => [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Save template') as HTMLButtonElement;
        expect(save().disabled).toBe(true);
        (document.body.querySelectorAll('.channel-list input')[1] as HTMLInputElement).click();
        await flushPromises();
        expect(save().disabled).toBe(false);
        w.unmount();
    });

    it('cannot be saved with a name the TAK Server upload refuses, and says so', async () => {
        const list = checklist();
        list.details.templateName = "Bob's cordon";
        const w = mount(SaveTemplateDialog, { props: { relay: stubRelay(), checklist: list, channels: ['Police'] }, attachTo: document.body });
        await flushPromises();
        expect(document.body.textContent).toContain('has a character that a template in chosen channels cannot have');
        expect(([...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Save template') as HTMLButtonElement).disabled).toBe(true);
        w.unmount();
    });
});
