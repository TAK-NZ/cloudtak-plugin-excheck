import { describe, expect, it } from 'vitest';
import { MAX_LINKS, linkedChecklists, withChecklist, withoutChecklist } from '../lib/eventLinks.ts';

const A = '4b57a120-5fa2-4ac5-9957-791dc30486c2';
const B = '4fdd7721-03a4-42cf-b8d2-a932c8d1c616';

describe('the checklists of an Event', () => {
    it('are read from the metadata, without anything that is not a UID or is there twice', () => {
        expect(linkedChecklists(undefined)).toEqual([]);
        expect(linkedChecklists({})).toEqual([]);
        expect(linkedChecklists({ excheck: 'x' })).toEqual([]);
        expect(linkedChecklists({ excheck: { checklists: 'x' } })).toEqual([]);
        expect(linkedChecklists({ excheck: { checklists: [A, 5, '../x', A, B, null] } })).toEqual([A, B]);
    });

    it('are linked and unlinked without touching the rest of the metadata', () => {
        const metadata = { owner: 'alex', excheck: { other: 1 } };
        const linked = withChecklist(metadata, A);
        expect(linked).toEqual({ owner: 'alex', excheck: { other: 1, checklists: [A] } });
        expect(metadata).toEqual({ owner: 'alex', excheck: { other: 1 } });
        expect(withChecklist(linked, B).excheck).toEqual({ other: 1, checklists: [A, B] });
        expect(withoutChecklist(withChecklist(linked, B), A).excheck).toEqual({ other: 1, checklists: [B] });
    });

    it('leave no key of the plugin behind when the last one is unlinked', () => {
        expect(withoutChecklist({ owner: 'alex', excheck: { checklists: [A] } }, A)).toEqual({ owner: 'alex' });
    });

    it('are not linked twice, when they are not UIDs or when the Event is at the limit', () => {
        const metadata = { excheck: { checklists: [A] } };
        expect(withChecklist(metadata, A)).toBe(metadata);
        expect(withChecklist(metadata, 'nope')).toBe(metadata);
        expect(withoutChecklist(metadata, B)).toBe(metadata);
        const full = { excheck: { checklists: Array.from({ length: MAX_LINKS }, (_, i) => `00000000-0000-0000-0000-${String(i).padStart(12, '0')}`) } };
        expect(withChecklist(full, A)).toBe(full);
    });
});
