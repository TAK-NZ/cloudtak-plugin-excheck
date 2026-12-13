import { describe, expect, it, vi } from 'vitest';
import ExCheckRelay, { RelayError } from '../lib/relay.ts';
import type { Host } from '../lib/types.ts';
import { checklist } from './fixtures.ts';

function json(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

function setup(answer: (url: string, init: RequestInit) => Response | Promise<Response>, token: string | null = 'tok') {
    const calls: Array<{ url: string; init: RequestInit }> = [];
    const host: Host = {
        origin: () => 'https://cot.test',
        token: async () => token ?? undefined,
        fetch: vi.fn(async (url: string, init?: RequestInit) => {
            calls.push({ url, init: init || {} });
            return await answer(url, init || {});
        }),
    };
    return { relay: new ExCheckRelay(host), calls, host };
}

describe('ExCheckRelay', () => {
    it('sends the session token and asks for JSON', async () => {
        const { relay, calls } = setup(() => json({ total: 0, items: [] }));
        expect(await relay.active()).toEqual([]);

        expect(calls[0].url).toBe('https://cot.test/api/marti/excheck/checklist');
        const headers = calls[0].init.headers as Record<string, string>;
        expect(headers.Authorization).toBe('Bearer tok');
        expect(headers.Accept).toBe('application/json');
        expect(headers['Content-Type']).toBeUndefined();
        expect(calls[0].init.method).toBe('GET');
    });

    it('does not call the server without a session', async () => {
        const { relay, host } = setup(() => json({}), null);
        await expect(relay.active()).rejects.toMatchObject({ name: 'RelayError', status: 401 });
        expect(host.fetch).not.toHaveBeenCalled();
    });

    it('puts a task as JSON with the UIDs encoded in the path', async () => {
        const { relay, calls } = setup(() => json({ created: false }));
        const task = checklist().tasks[1];
        expect(await relay.putTask('check list/1', { ...task, uid: 'task 1' })).toEqual({ created: false });

        expect(calls[0].url).toBe('https://cot.test/api/marti/excheck/checklist/check%20list%2F1/task/task%201');
        expect(calls[0].init.method).toBe('PUT');
        expect((calls[0].init.headers as Record<string, string>)['Content-Type']).toBe('application/json');
        expect(JSON.parse(String(calls[0].init.body)).values).toEqual(task.values);
    });

    it('links a Data Sync with or without a password, and unlinks it', async () => {
        const { relay, calls } = setup(() => json({ status: 200, message: 'ok' }));
        await relay.link('c1', 'Op Kauri');
        await relay.link('c1', 'Op Kauri', 'secret');
        await relay.unlink('c1', 'Op Kauri');

        expect(calls[0].url).toBe('https://cot.test/api/marti/excheck/checklist/c1/mission/Op%20Kauri');
        expect(JSON.parse(String(calls[0].init.body))).toEqual({});
        expect(JSON.parse(String(calls[1].init.body))).toEqual({ password: 'secret' });
        expect(calls[2].init.method).toBe('DELETE');
    });

    it('starts a checklist from a template and creates templates', async () => {
        const { relay, calls } = setup((url) => url.endsWith('/start') ? json(checklist()) : json({ uid: 'new-template' }));

        expect((await relay.start('tpl', { name: 'Cordon', description: '' })).details.uid).toBe('c1');
        expect(await relay.createTemplate(checklist())).toBe('new-template');
        expect(await relay.createTemplateFromCSV('a\nb\nc', 'Roads', 'Close roads')).toBe('new-template');

        expect(calls[0].url).toBe('https://cot.test/api/marti/excheck/template/tpl/start');
        expect(calls[0].init.method).toBe('POST');
        expect(calls[1].url).toBe('https://cot.test/api/marti/excheck/template');
        expect(JSON.parse(String(calls[2].init.body))).toEqual({ csv: 'a\nb\nc', name: 'Roads', description: 'Close roads' });
    });

    it('asks for the channels of a template, and sends the channels for a CSV', async () => {
        const { relay, calls } = setup((url) => url.endsWith('/channels') ? json({ channels: ['Police', 'FENZ'] }) : json({ uid: 'new-template' }));
        expect(await relay.templateChannels('tpl 1')).toEqual(['Police', 'FENZ']);
        expect(calls[0].url).toBe('https://cot.test/api/marti/excheck/template/tpl%201/channels');
        expect(await relay.createTemplateFromCSV('a\nb\nc', 'Roads', 'Close roads', ['Police'])).toBe('new-template');
        expect(JSON.parse(String(calls[1].init.body))).toEqual({ csv: 'a\nb\nc', name: 'Roads', description: 'Close roads', channels: ['Police'] });
    });
    it('lists the Events that are going on, with their metadata', async () => {
        const { relay, calls } = setup(() => json({
            items: [
                { id: 'e1', name: 'Flood', active: true, metadata: { excheck: { checklists: ['c1'] } } },
                { id: 'e2', name: 'Over', active: false, metadata: {} },
                { id: 'e3', name: 'No metadata', active: true },
                { name: 'No id', active: true },
            ],
        }));
        expect(await relay.events()).toEqual([
            { id: 'e1', name: 'Flood', active: true, metadata: { excheck: { checklists: ['c1'] } }, channelNames: [] },
            { id: 'e3', name: 'No metadata', active: true, metadata: {}, channelNames: [] },
        ]);
        // One page was short, so it is the last
        const pages = calls.filter(c => c.url.includes('/api/core/event?'));
        expect(pages).toHaveLength(1);
        expect(pages[0].url).toBe('https://cot.test/api/core/event?limit=100&page=0&sort=created&order=desc');
    });
    it('reads another page of Events while the pages are full, and stops at five', async () => {
        const full = (n: number) => Array.from({ length: 100 }, (_, i) => ({ id: `e${n}-${i}`, name: `Event ${n}-${i}`, active: i % 2 === 0, metadata: {} }));
        const { relay, calls } = setup((url) => url.includes('/api/marti/group') ? json({ data: [] }) : json({ items: full(calls.filter(c => c.url.includes('/api/core/event?')).length) }));
        const events = await relay.events();
        const pages = calls.filter(c => c.url.includes('/api/core/event?'));
        expect(pages.map(c => new URL(c.url).searchParams.get('page'))).toEqual(['0', '1', '2', '3', '4']);
        // Only the active half is kept, and no page asks for more than the server allows
        expect(events).toHaveLength(250);
        expect(pages.every(c => Number(new URL(c.url).searchParams.get('limit')) <= 100)).toBe(true);
    });
    it('has no channels for a template that was not made here', async () => {
        const { relay } = setup(() => json({}));
        expect(await relay.templateChannels('old')).toBeUndefined();
    });
    it('turns an error answer into a RelayError with the message of the server', async () => {
        const { relay } = setup(() => json({ status: 404, message: 'The checklist was not found on the TAK Server' }, 404));
        const err = await relay.checklist('gone').catch(e => e);
        expect(err).toBeInstanceOf(RelayError);
        expect(err.status).toBe(404);
        expect(err.message).toBe('The checklist was not found on the TAK Server');
    });

    it('still reports an error answer that is not JSON', async () => {
        const { relay } = setup(() => new Response('<html>Bad Gateway</html>', { status: 502 }));
        await expect(relay.checklist('c1')).rejects.toMatchObject({ status: 502, message: 'The request failed (502)' });
    });

    it('reports a server that cannot be reached', async () => {
        const host: Host = {
            origin: () => 'https://cot.test',
            token: async () => 'tok',
            fetch: async () => { throw new TypeError('Failed to fetch'); },
        };
        await expect(new ExCheckRelay(host).checklist('c1')).rejects.toMatchObject({ status: 0, message: 'The server could not be reached' });
    });

    it('lets the caller cancel a request', async () => {
        const ctl = new AbortController();
        const host: Host = {
            origin: () => 'https://cot.test',
            token: async () => 'tok',
            // Like fetch: an aborted signal rejects, whether it was aborted before or during the request
            fetch: (_url, init) => new Promise((_resolve, reject) => {
                const abort = () => reject(new DOMException('Aborted', 'AbortError'));
                if (init?.signal?.aborted) abort();
                else init?.signal?.addEventListener('abort', abort);
            }),
        };
        const pending = new ExCheckRelay(host).checklist('c1', ctl.signal);
        ctl.abort();
        await expect(pending).rejects.toMatchObject({ name: 'AbortError' });
    });
});
