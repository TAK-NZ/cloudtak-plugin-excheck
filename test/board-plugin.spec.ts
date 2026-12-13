import { beforeEach, describe, expect, it, vi } from 'vitest';
vi.mock('../lib/host.ts', () => ({
    host: { origin: () => 'https://cot.test', token: async () => 'tok', fetch: vi.fn() },
    saveBlob: vi.fn(),
}));
import ExCheckBoardPlugin from '../board.ts';
import { EVENT_TAB_KEY } from '../lib/constants.ts';
import { GATE_KEY } from '../lib/gate.ts';
import type { PluginAPI } from '@tak-ps/cloudtak';
function fakeApi(over: Record<string, unknown> = {}) {
    const unsubscribe = vi.fn();
    const api = {
        eventTabs: { add: vi.fn(), remove: vi.fn() },
        eventCardRows: { add: vi.fn(), remove: vi.fn() },
        boardColumnRules: { add: vi.fn(), remove: vi.fn() },
        missions: { changes: vi.fn(() => ({ subscribe: () => ({ unsubscribe }) })) },
        ...over,
    };
    return { api: api as unknown as PluginAPI, mocks: api, unsubscribe };
}
beforeEach(() => {
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
});
describe('the part of the plugin on the Event Board page', () => {
    it('adds the tab of an Event, the row of its card and the rule of a Column, and takes them off again', async () => {
        const { api, mocks, unsubscribe } = fakeApi();
        const plugin = await ExCheckBoardPlugin.install({} as never, api);
        await plugin.enable();
        expect(mocks.eventTabs.add).toHaveBeenCalledWith(expect.objectContaining({ key: EVENT_TAB_KEY, label: 'Checklists' }));
        expect(mocks.eventCardRows.add).toHaveBeenCalledWith(expect.objectContaining({ key: EVENT_TAB_KEY }));
        expect(mocks.boardColumnRules.add).toHaveBeenCalledWith(expect.objectContaining({ key: GATE_KEY }));
        // The row is for an Event that links to a checklist
        const row = mocks.eventCardRows.add.mock.calls[0][0] as { match: (e: { metadata: Record<string, unknown> }) => boolean };
        expect(row.match({ metadata: {} })).toBe(false);
        expect(row.match({ metadata: { excheck: { checklists: ['8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111'] } } })).toBe(true);
        await plugin.disable();
        expect(unsubscribe).toHaveBeenCalled();
        expect(mocks.eventTabs.remove).toHaveBeenCalledWith(EVENT_TAB_KEY);
        expect(mocks.eventCardRows.remove).toHaveBeenCalledWith(EVENT_TAB_KEY);
        expect(mocks.boardColumnRules.remove).toHaveBeenCalledWith(GATE_KEY);
    });
    it('still adds the rule of a Column when this CloudTAK cannot add the tab of an Event', async () => {
        const { api, mocks } = fakeApi({ eventTabs: { add: () => { throw new Error('not supported'); }, remove: vi.fn() } });
        const plugin = await ExCheckBoardPlugin.install({} as never, api);
        await plugin.enable();
        expect(mocks.boardColumnRules.add).toHaveBeenCalledTimes(1);
        expect(mocks.eventCardRows.add).not.toHaveBeenCalled();
        await expect(plugin.disable()).resolves.toBeUndefined();
    });
});
