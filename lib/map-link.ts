/**
 * Opening a page of the app from the Event Board page, in a map tab that is already open.
 *
 * The board page and the map are the same origin, so they can talk over a `BroadcastChannel`. The board asks whether a map tab is
 * open, the tabs that are answer, the board tells the one that was used last to open the page, and that tab goes there without
 * reloading. A browser does not let a page bring another tab to the front, so the board says where the page was opened and the tab
 * that took it flashes its title while it is in the background. When no tab answers, or the one that was asked does not confirm, the
 * page opens in a new tab.
 *
 * The messages carry a path of the app and nothing else, and a tab goes only to a path of a page this plugin links to.
 */
export const CHANNEL = 'cloudtak-plugin-excheck-open';
/** How long the board waits for the map tabs to answer, and for the chosen one to confirm. Short, as a new tab can only be opened while the click is fresh */
export const ANSWER_MS = 300;
export const CONFIRM_MS = 800;
/** The pages of the app that the plugin links to: an Event, a Data Sync and a checklist */
export const ALLOWED_PREFIXES = ['/event/', '/menu/missions/', '/menu/excheck/'];
type Ping = { type: 'ping'; ask: string };
type Pong = { type: 'pong'; ask: string; tab: string; active: number; visible: boolean };
type Open = { type: 'open'; ask: string; tab: string; path: string };
type Opened = { type: 'opened'; ask: string; tab: string };
type Message = Ping | Pong | Open | Opened;
type Channel = Pick<BroadcastChannel, 'postMessage' | 'close' | 'addEventListener' | 'removeEventListener'>;
/** What is needed of the browser, so it can be replaced in a test */
export interface Env {
    channel(): Channel | undefined;
    /** Opens the path in a new tab */
    openTab(path: string): void;
    wait(ms: number): Promise<void>;
}
const channel = (): Channel | undefined => (typeof BroadcastChannel === 'undefined' ? undefined : new BroadcastChannel(CHANNEL));
const browser: Env = {
    channel,
    openTab: (path) => { window.open(path, '_blank', 'noopener'); },
    wait: (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
};
const newId = (): string => Math.random().toString(36).slice(2) + Date.now().toString(36);
/** A path of a page this plugin links to, and nothing else: no other site, no script, no page of the app it has no business with */
export function isAllowedPath(path: unknown): path is string {
    return typeof path === 'string'
        && path.length < 300
        && /^\/[A-Za-z0-9._~\-/%]*$/.test(path)
        && !path.includes('..')
        && ALLOWED_PREFIXES.some((p) => path.startsWith(p));
}
/**
 * Open a page of the app from the board. Returns `reused` when a map tab that was already open took it, and `opened` when it is in
 * a new tab
 */
export async function openOnMap(path: string, env: Env = browser): Promise<'reused' | 'opened'> {
    const ch = env.channel();
    if (!ch) {
        env.openTab(path);
        return 'opened';
    }
    const ask = newId();
    const pongs: Pong[] = [];
    let confirmed = false;
    const listener = (event: Event): void => {
        const m = (event as MessageEvent<Message>).data;
        if (!m || m.ask !== ask) return;
        if (m.type === 'pong') pongs.push(m);
        if (m.type === 'opened') confirmed = true;
    };
    ch.addEventListener('message', listener);
    try {
        ch.postMessage({ type: 'ping', ask } satisfies Ping);
        await env.wait(ANSWER_MS);
        // The tab that was used last, and one that is on screen before one that is not
        const best = [...pongs].sort((a, b) => Number(b.visible) - Number(a.visible) || b.active - a.active)[0];
        if (best) {
            ch.postMessage({ type: 'open', ask, tab: best.tab, path } satisfies Open);
            await env.wait(CONFIRM_MS);
            if (confirmed) return 'reused';
        }
    } finally {
        ch.removeEventListener('message', listener);
        ch.close();
    }
    env.openTab(path);
    return 'opened';
}
/** What the map tab needs of the page, so it can be replaced in a test */
export interface MapEnv {
    channel(): Channel | undefined;
    now(): number;
    visible(): boolean;
    /** Marks the tab, so the person sees which one took the page: the title flashes while the tab is in the background */
    notify(): void;
}
const page: MapEnv = {
    channel,
    now: () => Date.now(),
    visible: () => document.visibilityState === 'visible',
    notify: () => {
        if (document.visibilityState === 'visible') return;
        const title = document.title.replace(/^\u25CF /, '');
        document.title = `\u25CF ${title}`;
        const restore = (): void => {
            if (document.visibilityState !== 'visible') return;
            document.title = title;
            document.removeEventListener('visibilitychange', restore);
        };
        document.addEventListener('visibilitychange', restore);
    },
};
/** In the map tab: answer the board and go to the page it asks for, when it is one of the pages the plugin links to. Returns what stops it */
export function listenForOpens(go: (path: string) => void, env: MapEnv = page): () => void {
    const ch = env.channel();
    if (!ch) return () => undefined;
    const tab = newId();
    let active = env.now();
    // The tab that was used last answers first, which is the one the person is working in
    const touch = (): void => { active = env.now(); };
    const events = ['focus', 'pointerdown', 'keydown', 'visibilitychange'] as const;
    if (typeof window !== 'undefined') for (const e of events) window.addEventListener(e, touch, { passive: true });
    const listener = (event: Event): void => {
        const m = (event as MessageEvent<Message>).data;
        if (!m || typeof m !== 'object') return;
        if (m.type === 'ping') {
            ch.postMessage({ type: 'pong', ask: m.ask, tab, active, visible: env.visible() } satisfies Pong);
        } else if (m.type === 'open' && m.tab === tab && isAllowedPath(m.path)) {
            go(m.path);
            env.notify();
            ch.postMessage({ type: 'opened', ask: m.ask, tab } satisfies Opened);
        }
    };
    ch.addEventListener('message', listener);
    return () => {
        ch.removeEventListener('message', listener);
        ch.close();
        if (typeof window !== 'undefined') for (const e of events) window.removeEventListener(e, touch);
    };
}
