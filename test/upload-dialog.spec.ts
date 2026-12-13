import { afterEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
import type { VueWrapper } from '@vue/test-utils';
import UploadDialog from '../lib/UploadDialog.vue';
import type ExCheckRelay from '../lib/relay.ts';
let wrapper: VueWrapper | undefined;
afterEach(() => {
    wrapper?.unmount();
    wrapper = undefined;
});
function mountDialog(createTemplateFromCSV = vi.fn(async () => 'new-template')) {
    const relay = { createTemplateFromCSV } as unknown as ExCheckRelay;
    wrapper = mount(UploadDialog, { props: { relay, channels: ['Police', 'FENZ'] }, attachTo: document.body });
    return { relay, createTemplateFromCSV };
}
/** A CSV file in the file input, as a browser hands it over */
async function pick(name: string, text: string): Promise<void> {
    const input = document.body.querySelector<HTMLInputElement>('#excheck-upload-file');
    if (!input) throw new Error('No file input');
    const file = new File([text], name, { type: 'text/csv' });
    Object.defineProperty(input, 'files', { value: [file], configurable: true });
    input.dispatchEvent(new Event('change'));
    await flushPromises();
}
const upload = () => {
    const found = [...document.body.querySelectorAll('button')].find(b => b.textContent?.trim() === 'Upload');
    if (!found) throw new Error('No Upload button');
    return found;
};
describe('the upload of a template CSV', () => {
    it('offers the channels, and needs one before it uploads', async () => {
        const { createTemplateFromCSV } = mountDialog();
        await pick('roads.csv', 'a\nb\nc');
        expect(document.body.querySelectorAll('.channel-list input')).toHaveLength(2);
        expect(upload().disabled).toBe(true);
        document.body.querySelectorAll<HTMLInputElement>('.channel-list input')[1].click();
        await flushPromises();
        expect(upload().disabled).toBe(false);
        upload().click();
        await flushPromises();
        expect(createTemplateFromCSV).toHaveBeenCalledWith('a\nb\nc', 'roads', '', ['FENZ']);
        expect(wrapper?.emitted('created')).toHaveLength(1);
    });
    it('holds back a name that the upload of a template in chosen channels would refuse', async () => {
        mountDialog();
        await pick("it's.csv", 'a\nb\nc');
        document.body.querySelectorAll<HTMLInputElement>('.channel-list input')[0].click();
        await flushPromises();
        expect(document.body.textContent).toContain('cannot have, such as an apostrophe');
        expect(upload().disabled).toBe(true);
    });
    it('shows the error and does not close when the upload fails', async () => {
        mountDialog(vi.fn(async () => { throw new Error('Not in that channel'); }));
        await pick('roads.csv', 'a\nb\nc');
        document.body.querySelectorAll<HTMLInputElement>('.channel-list input')[0].click();
        await flushPromises();
        upload().click();
        await flushPromises();
        expect(document.body.textContent).toContain('Not in that channel');
        expect(wrapper?.emitted('created')).toBeUndefined();
    });
});
