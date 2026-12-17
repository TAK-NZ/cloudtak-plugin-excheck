import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { flushPromises, mount } from '@vue/test-utils';
const state = vi.hoisted(() => ({ open: vi.fn() }));
vi.mock('vue-router', () => ({ useRouter: () => ({}) }));
vi.mock('../lib/openChecklist.ts', () => ({ openInApp: state.open }));
import EventBadge from '../lib/EventBadge.vue';
import MissionBadge from '../lib/MissionBadge.vue';
import type ExCheckRelay from '../lib/relay.ts';
const relay = { dataSync: vi.fn(async () => ({ guid: 'found-guid' })) } as unknown as ExCheckRelay;
beforeEach(() => {
    vi.useFakeTimers();
    state.open.mockReset();
});
afterEach(() => vi.useRealTimers());
describe('the badges of the Event and the Data Sync of a checklist', () => {
    it('open the Data Sync, and say that a map tab that was open took it, for a few seconds', async () => {
        state.open.mockResolvedValue('reused');
        const w = mount(MissionBadge, { props: { name: 'NEL-USAR-1', guid: 'g1', relay } });
        await w.find('button').trigger('click');
        await flushPromises();
        expect(state.open).toHaveBeenCalledWith(expect.anything(), '/menu/missions/g1');
        expect(w.find('[role=status]').text()).toBe('Opened in your map tab');
        await vi.advanceTimersByTimeAsync(8100);
        expect(w.find('[role=status]').exists()).toBe(false);
    });
    it('say nothing when the page opened in a new tab, or here', async () => {
        const w = mount(MissionBadge, { props: { name: 'NEL-USAR-1', guid: 'g1', relay } });
        for (const where of ['opened', 'here']) {
            state.open.mockResolvedValue(where);
            await w.find('button').trigger('click');
            await flushPromises();
            expect(w.find('[role=status]').exists()).toBe(false);
        }
    });
    it('find the Data Sync of a name when the app does not know it, then open it', async () => {
        state.open.mockResolvedValue('opened');
        const w = mount(MissionBadge, { props: { name: 'Other', relay } });
        await w.find('button').trigger('click');
        await flushPromises();
        expect(state.open).toHaveBeenCalledWith(expect.anything(), '/menu/missions/found-guid');
    });
    it('open the Event, and say where it opened', async () => {
        state.open.mockResolvedValue('reused');
        const w = mount(EventBadge, { props: { id: 'e 1', name: 'Flood' } });
        await w.find('button').trigger('click');
        await flushPromises();
        expect(state.open).toHaveBeenCalledWith(expect.anything(), '/event/e%201');
        expect(w.find('[role=status]').text()).toBe('Opened in your map tab');
    });
});
