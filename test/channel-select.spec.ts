import { afterEach, describe, expect, it } from 'vitest';
import { mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import ChannelSelect from '../lib/ChannelSelect.vue';
let wrapper: VueWrapper | undefined;
afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
});
const many = Array.from({ length: 20 }, (_, i) => `Channel ${i + 1}`);
const names = (w: VueWrapper) => w.findAll('.channel-name').map(n => n.text());
describe('the choice of channels', () => {
    it('has no filter for a short list, and says so when the user can write to no channel', () => {
        wrapper = mount(ChannelSelect, { props: { options: ['Police', 'FENZ'], modelValue: [] } });
        expect(wrapper.find('input[type="text"], input[type="search"]').exists()).toBe(false);
        wrapper.unmount();
        wrapper = mount(ChannelSelect, { props: { options: [], modelValue: [] } });
        expect(wrapper.text()).toContain('You are not subscribed to a channel you can write to');
    });
    it('has a filter for a long list that narrows it by name, whatever the case', async () => {
        wrapper = mount(ChannelSelect, { props: { options: many, modelValue: [] } });
        expect(names(wrapper)).toHaveLength(20);
        await wrapper.find('input[type="text"], input[type="search"]').setValue('channel 1');
        expect(names(wrapper)).toEqual(['Channel 1', 'Channel 10', 'Channel 11', 'Channel 12', 'Channel 13', 'Channel 14', 'Channel 15', 'Channel 16', 'Channel 17', 'Channel 18', 'Channel 19']);
        await wrapper.find('input[type="text"], input[type="search"]').setValue('nothing like this');
        expect(wrapper.text()).toContain('No channel matches.');
    });
    it('keeps what is ticked while the filter hides it, and says that it does', async () => {
        wrapper = mount(ChannelSelect, { props: { options: many, modelValue: ['Channel 20'] } });
        await wrapper.find('input[type="text"], input[type="search"]').setValue('channel 2');
        expect(names(wrapper)).toEqual(['Channel 2', 'Channel 20']);
        await wrapper.find('input[type="text"], input[type="search"]').setValue('channel 5');
        expect(names(wrapper)).toEqual(['Channel 5']);
        expect(wrapper.text()).toContain('1 ticked, including any the filter hides.');
        await wrapper.find('.channel-list input').setValue(true);
        expect(wrapper.emitted('update:modelValue')?.at(-1)).toEqual([['Channel 20', 'Channel 5']]);
    });
});
