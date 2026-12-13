import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mount } from '@vue/test-utils';

const nav = vi.hoisted(() => ({ push: vi.fn() }));

vi.mock('vue-router', () => ({
    useRoute: () => ({ params: {}, query: {} }),
    useRouter: () => ({ push: nav.push, replace: vi.fn(), back: vi.fn(), hasRoute: () => true }),
}));

import GateDialog from '../lib/GateDialog.vue';
import GateSetting from '../lib/GateSetting.vue';
import { gateOn, incomplete } from '../lib/gate.ts';
import { RelayError } from '../lib/relay.ts';
import type ExCheckRelay from '../lib/relay.ts';
import type { Checklist } from '../lib/types.ts';
import { checklist, task } from './fixtures.ts';

const A = '4b57a120-5fa2-4ac5-9957-791dc30486c2';
const B = '4fdd7721-03a4-42cf-b8d2-a932c8d1c616';
const C = '0e88de25-8646-45d8-b11e-048ab90dd411';
const NOW = Date.parse('2026-12-12T10:30:00.000Z');

/** Every task of the checklist is done */
function complete(): Checklist {
    const list = checklist();
    list.tasks = list.tasks.map(t => t.lineBreak ? t : { ...t, status: 'Complete' as const });
    return list;
}

function relayOf(answers: Record<string, Checklist | Error>): ExCheckRelay {
    return {
        checklist: vi.fn(async (uid: string) => {
            const answer = answers[uid];
            if (answer instanceof Error) throw answer;
            return structuredClone(answer);
        }),
    } as unknown as ExCheckRelay;
}

const metadata = (...uids: string[]) => ({ excheck: { checklists: uids } });

describe('the rule that an Event moves only when its checklists are complete', () => {
    it('is on for a setting of the plugin, and off for anything else', () => {
        expect(gateOn({ complete: true })).toBe(true);
        for (const setting of [undefined, null, false, true, {}, { complete: false }, 'yes']) expect(gateOn(setting)).toBe(false);
    });

    it('lets an Event with no checklist, or with complete ones, move', async () => {
        expect(await incomplete(relayOf({}), {}, NOW)).toEqual([]);
        expect(await incomplete(relayOf({ [A]: complete() }), metadata(A), NOW)).toEqual([]);
    });

    it('lists a checklist that is not complete with its open tasks, the overdue ones first', async () => {
        const items = await incomplete(relayOf({ [A]: checklist() }), metadata(A), NOW);
        expect(items).toHaveLength(1);
        expect(items[0]).toMatchObject({ uid: A, name: 'Waimakariri cordon', done: 2, total: 5, overdue: 2, openCount: 3 });
        // Register residents and the welfare centre are overdue, Hand over is not
        expect(items[0].open).toEqual(['Register residents', 'Open the welfare centre', 'Hand over']);
    });

    it('names at most five tasks and says how many are open', async () => {
        const list = checklist();
        list.tasks = Array.from({ length: 8 }, (_, i) => task({ uid: `t${i}`, number: i, values: [`Task ${i}`, 'IC', ''] }));
        const [item] = await incomplete(relayOf({ [A]: list }), metadata(A), NOW);
        expect(item.openCount).toBe(8);
        expect(item.open).toEqual(['Task 0', 'Task 1', 'Task 2', 'Task 3', 'Task 4']);
    });

    it('does not count a checklist that was stopped, and keeps the order of the Event', async () => {
        const second = checklist();
        second.details.name = 'Kaiapoi welfare centre';
        const items = await incomplete(relayOf({ [A]: new RelayError(404, 'gone'), [B]: second, [C]: checklist() }), metadata(A, B, C), NOW);
        expect(items.map(i => i.uid)).toEqual([B, C]);
    });

    it('lists a checklist that cannot be read, because it is not known to be complete', async () => {
        const items = await incomplete(relayOf({ [A]: new RelayError(502, 'The TAK Server could not be reached') }), metadata(A), NOW);
        expect(items).toEqual([expect.objectContaining({ uid: A, error: 'The TAK Server could not be reached', openCount: 0 })]);
    });
});

describe('the setting of the rule on a Column', () => {
    it('shows whether it is on, and sends the setting or none', async () => {
        const w = mount(GateSetting, { props: { modelValue: { complete: true } } });
        const box = w.find('input[type="checkbox"]');
        expect((box.element as HTMLInputElement).checked).toBe(true);
        await box.setValue(false);
        await box.setValue(true);
        expect(w.emitted('update:modelValue')).toEqual([[undefined], [{ complete: true }]]);
    });
});

describe('the dialog of the rule', () => {
    beforeEach(() => nav.push.mockClear());

    const items = [{ uid: A, name: 'Waimakariri cordon', done: 7, total: 12, overdue: 2, open: ['Register vulnerable residents', 'Open Kaiapoi welfare centre'], openCount: 5 }];
    const props = { items, event: { id: 'e1', name: 'Waimakariri flooding' }, column: { id: 'c2', name: 'Closed' } };

    it('says what is open and opens the checklist', async () => {
        const w = mount(GateDialog, { props });
        expect(w.text()).toContain('Waimakariri flooding cannot move to Closed until its checklist is complete.');
        expect(w.text()).toContain('7/12');
        expect(w.text()).toContain('5 tasks open, 2 overdue: Register vulnerable residents, Open Kaiapoi welfare centre and 3 more');
        await w.findAll('button').find(b => b.text() === 'Open checklist')?.trigger('click');
        expect(nav.push).toHaveBeenCalledWith({ name: 'home-menu-plugin-excheck-view', params: { uid: A } });
        expect(w.emitted('close')).toHaveLength(1);
    });

    it('closes without moving anything on Cancel, and says when a checklist could not be read', async () => {
        const w = mount(GateDialog, {
            props: { ...props, items: [{ uid: A, name: 'A checklist of this Event', done: 0, total: 0, overdue: 0, open: [], openCount: 0, error: 'The TAK Server could not be reached' }] },
        });
        expect(w.text()).toContain('could not be read, so it is not known whether it is complete: The TAK Server could not be reached');
        await w.findAll('button').find(b => b.text() === 'Cancel')?.trigger('click');
        expect(w.emitted('close')).toHaveLength(1);
        expect(nav.push).not.toHaveBeenCalled();
    });
});
