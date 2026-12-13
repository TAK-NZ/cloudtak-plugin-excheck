import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ProgressStore from '../lib/progressStore.ts';
import { RelayError } from '../lib/relay.ts';
import type ExCheckRelay from '../lib/relay.ts';

const read = (uid: string) => ({ uid, name: '', total: 12, done: 7, overdue: 2, read: '2026-12-12T10:00:00.000Z' });

function store(progress: ReturnType<typeof vi.fn>, ttl = 15000, limit = 4): ProgressStore {
    return new ProgressStore({ progress } as unknown as ExCheckRelay, ttl, limit);
}

beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-12T10:30:00.000Z'));
});

afterEach(() => vi.useRealTimers());

describe('the progress of the checklists on the cards of the board', () => {
    it('is asked for once for a card that is drawn again and for two cards of the same checklist', async () => {
        const progress = vi.fn(async (uid: string) => read(uid));
        const s = store(progress);
        const [a, b] = await Promise.all([s.get('c1'), s.get('c1')]);
        expect(a).toEqual(read('c1'));
        expect(b).toBe(a);
        await s.get('c1');
        expect(progress).toHaveBeenCalledTimes(1);
    });

    it('is asked for again once the answer is old', async () => {
        const progress = vi.fn(async (uid: string) => read(uid));
        const s = store(progress);
        await s.get('c1');
        vi.setSystemTime(new Date('2026-12-12T10:30:16.000Z'));
        await s.get('c1');
        expect(progress).toHaveBeenCalledTimes(2);
    });

    it('is asked for again when the TAK Server announced a change, and the listeners are told', async () => {
        const progress = vi.fn(async (uid: string) => read(uid));
        const s = store(progress);
        const told: string[] = [];
        const off = s.onChange(uid => told.push(uid));
        await s.get('c1');
        s.invalidate('c1');
        await s.get('c1');
        expect(told).toEqual(['c1']);
        expect(progress).toHaveBeenCalledTimes(2);
        off();
        s.invalidate('c1');
        expect(told).toEqual(['c1']);
    });

    it('asks for a few checklists at once, and the rest as those are answered', async () => {
        let running = 0;
        let most = 0;
        const progress = vi.fn(async (uid: string) => {
            running++;
            most = Math.max(most, running);
            await Promise.resolve();
            await Promise.resolve();
            running--;
            return read(uid);
        });
        const s = store(progress, 15000, 2);
        const all = await Promise.all(['a', 'b', 'c', 'd', 'e'].map(uid => s.get(uid)));
        expect(all.map(p => p?.uid)).toEqual(['a', 'b', 'c', 'd', 'e']);
        expect(most).toBe(2);
    });

    it('has nothing for a checklist that was stopped, or one that cannot be read, and tries the second again soon', async () => {
        const progress = vi.fn(async (uid: string) => {
            if (uid === 'gone') throw new RelayError(404, 'not found');
            throw new RelayError(502, 'down');
        });
        const s = store(progress);
        expect(await s.get('gone')).toBeUndefined();
        expect(await s.get('down')).toBeUndefined();
        await s.get('gone');
        await s.get('down');
        expect(progress).toHaveBeenCalledTimes(2);
        vi.setSystemTime(new Date('2026-12-12T10:30:04.000Z'));
        await s.get('gone');
        await s.get('down');
        expect(progress).toHaveBeenCalledTimes(3);
    });
});
