import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ANSWER_MS, CONFIRM_MS, isAllowedPath, listenForOpens, openOnMap } from '../lib/map-link.ts';
import type { Env, MapEnv } from '../lib/map-link.ts';
type Listener = (event: Event) => void;
/** A BroadcastChannel that reaches every other channel of the bus at once, as the browser does between tabs */
function bus() {
    const all = new Set<{ listeners: Set<Listener> }>();
    const make = () => {
        const mine = { listeners: new Set<Listener>() };
        all.add(mine);
        return {
            postMessage: (data: unknown) => { for (const other of all) if (other !== mine) for (const l of other.listeners) l({ data } as MessageEvent); },
            close: () => { all.delete(mine); },
            addEventListener: (_: string, l: Listener) => { mine.listeners.add(l); },
            removeEventListener: (_: string, l: Listener) => { mine.listeners.delete(l); },
        };
    };
    return make as unknown as () => ReturnType<typeof make> & BroadcastChannel;
}
function setup() {
    const make = bus();
    const openTab = vi.fn();
    const board: Env = { channel: make, openTab, wait: (ms) => new Promise((r) => setTimeout(r, ms)) };
    const tab = (over: { active?: number; visible?: boolean } = {}) => {
        const go = vi.fn<(path: string) => void>();
        const notify = vi.fn();
        const env: MapEnv = { channel: make, now: () => over.active ?? 1000, visible: () => over.visible ?? true, notify };
        const stop = listenForOpens(go, env);
        return { go, notify, stop };
    };
    return { board, openTab, tab, make };
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
async function run(promise: Promise<'reused' | 'opened'>) {
    await vi.advanceTimersByTimeAsync(ANSWER_MS + CONFIRM_MS + 10);
    return promise;
}
const DATA_SYNC = '/menu/missions/1b2c3d4e-0000-4000-8000-000000000001';
describe('openOnMap', () => {
    it('opens a new tab when no map tab is open', async () => {
        const { board, openTab } = setup();
        expect(await run(openOnMap(DATA_SYNC, board))).toBe('opened');
        expect(openTab).toHaveBeenCalledWith(DATA_SYNC);
    });
    it('has a map tab that is open go to the page, and opens nothing new', async () => {
        const { board, openTab, tab } = setup();
        const a = tab();
        expect(await run(openOnMap(DATA_SYNC, board))).toBe('reused');
        expect(a.go).toHaveBeenCalledWith(DATA_SYNC);
        expect(a.notify).toHaveBeenCalledTimes(1);
        expect(openTab).not.toHaveBeenCalled();
    });
    it('uses the map tab that was used last, and one on screen before one that is hidden', async () => {
        const { board, tab } = setup();
        const old = tab({ active: 1000 });
        const recent = tab({ active: 5000 });
        expect(await run(openOnMap('/event/e1', board))).toBe('reused');
        expect(recent.go).toHaveBeenCalledWith('/event/e1');
        expect(old.go).not.toHaveBeenCalled();
        old.stop();
        recent.stop();
        const shown = tab({ active: 100, visible: true });
        const hidden = tab({ active: 99999, visible: false });
        expect(await run(openOnMap('/event/e2', board))).toBe('reused');
        expect(shown.go).toHaveBeenCalledWith('/event/e2');
        expect(hidden.go).not.toHaveBeenCalled();
    });
    it('opens a new tab when the map tab that answered does not take the page', async () => {
        const { board, openTab, make } = setup();
        const stuck = make();
        stuck.addEventListener('message', (e) => {
            const m = (e as MessageEvent).data as { type: string; ask: string };
            if (m.type === 'ping') stuck.postMessage({ type: 'pong', ask: m.ask, tab: 'stuck', active: 1, visible: true });
        });
        expect(await run(openOnMap(DATA_SYNC, board))).toBe('opened');
        expect(openTab).toHaveBeenCalledWith(DATA_SYNC);
    });
    it('opens a new tab in a browser that has no BroadcastChannel', async () => {
        const { board, openTab } = setup();
        expect(await run(openOnMap(DATA_SYNC, { ...board, channel: () => undefined }))).toBe('opened');
        expect(openTab).toHaveBeenCalledTimes(1);
    });
});
describe('listenForOpens', () => {
    it('does nothing for a page asked of another tab, or a message that is not its own', () => {
        const { tab, make } = setup();
        const a = tab();
        const other = make();
        other.postMessage({ type: 'open', ask: 'x', tab: 'someone-else', path: DATA_SYNC });
        for (const junk of [null, 'x', 5, {}, { type: 'open' }, { type: 'open', tab: 'x', path: '' }]) other.postMessage(junk);
        expect(a.go).not.toHaveBeenCalled();
    });
    it('goes only to a page the plugin links to, even when the message is addressed to it', async () => {
        const { board, tab } = setup();
        const a = tab();
        const ch = board.channel();
        const addressed = new Promise<string>((resolve) => ch?.addEventListener('message', (e) => {
            const m = (e as MessageEvent).data as { type: string; tab?: string };
            if (m.type === 'pong' && m.tab) resolve(m.tab);
        }));
        ch?.postMessage({ type: 'ping', ask: 'q' });
        const id = await addressed;
        for (const path of ['https://evil.example/', '//evil.example', '/login', '/menu/admin', '/event/../login', 'javascript:alert(1)', '/event/<script>']) {
            ch?.postMessage({ type: 'open', ask: 'q', tab: id, path });
        }
        expect(a.go).not.toHaveBeenCalled();
        ch?.postMessage({ type: 'open', ask: 'q', tab: id, path: '/event/e1' });
        expect(a.go).toHaveBeenCalledWith('/event/e1');
    });
    it('stops answering when it is stopped', async () => {
        const { board, openTab, tab } = setup();
        const a = tab();
        a.stop();
        expect(await run(openOnMap(DATA_SYNC, board))).toBe('opened');
        expect(a.go).not.toHaveBeenCalled();
        expect(openTab).toHaveBeenCalledTimes(1);
    });
});
describe('isAllowedPath', () => {
    it('takes an Event, a Data Sync and a checklist, and nothing else', () => {
        expect(isAllowedPath('/event/e1')).toBe(true);
        expect(isAllowedPath(DATA_SYNC)).toBe(true);
        expect(isAllowedPath('/menu/excheck/8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111')).toBe(true);
        for (const bad of [undefined, 5, '', '/', '/menu', '/event', '//event/x', 'event/x', '/event/a b', '/event/x?y=1', '/event/x#y', `/event/${'a'.repeat(300)}`]) {
            expect(isAllowedPath(bad)).toBe(false);
        }
    });
});
