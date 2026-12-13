import { vi } from 'vitest';
import ExCheckRelay from '../lib/relay.ts';
import type { EventChoice, Host } from '../lib/types.ts';
/** An Event as the API keeps it: `channels` are numbers, which the groups route turns into names */
export type FakeEvent = Omit<EventChoice, 'channelNames'> & { locked?: boolean; channels?: number[] };
function json(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
/**
 * The Event routes of CloudTAK's API with the rules of the real ones: a page of at most 100, `order` of asc or desc, a UID
 * path for one Event, and a metadata that replaces the one the Event has. A request the real route would refuse is refused, so a
 * test with this server fails where the real server would. The rules are the ones api/test/core-event.srv.test.ts holds the route to
 */
export function coreServer(events: FakeEvent[], opts: { startUid?: string; missionStatus?: number; groups?: Array<{ name: string; bitpos: number }>; checklistChannels?: string[] } = {}) {
    const requests: Array<{ method: string; path: string; body?: unknown }> = [];
    const host: Host = {
        origin: () => 'https://cot.test',
        token: async () => 'tok',
        fetch: vi.fn(async (input: string, init?: RequestInit) => {
            const url = new URL(input);
            const method = init?.method ?? 'GET';
            const body = init?.body ? JSON.parse(String(init.body)) : undefined;
            requests.push({ method, path: url.pathname + url.search, body });
            if (url.pathname === '/api/marti/group' && method === 'GET') {
                return json({ data: (opts.groups ?? []).flatMap(g => ['IN', 'OUT'].map(direction => ({ ...g, direction, active: true }))) });
            }
            if (url.pathname === '/api/core/event' && method === 'GET') {
                const limit = Number(url.searchParams.get('limit') ?? 10);
                const page = Number(url.searchParams.get('page') ?? 0);
                const order = url.searchParams.get('order') ?? 'asc';
                if (!Number.isInteger(limit) || limit < 1 || limit > 100) return json({ status: 400, message: `Validation Error GET /core/event: limit ${limit}` }, 400);
                if (!Number.isInteger(page) || page < 0) return json({ status: 400, message: 'Validation Error GET /core/event: page' }, 400);
                if (!['asc', 'desc'].includes(order)) return json({ status: 400, message: 'Validation Error GET /core/event: order' }, 400);
                const sorted = order === 'desc' ? [...events] : [...events].reverse();
                const items = sorted.slice(page * limit, (page + 1) * limit);
                return json({ total: events.length, items: items.map(e => ({ ...e, ended: e.active ? null : '2026-12-01T00:00:00.000Z' })) });
            }
            if (method === 'GET' && /^\/api\/marti\/excheck\/checklist\/[^/]+\/channels$/.test(url.pathname)) {
                return opts.checklistChannels ? json({ channels: opts.checklistChannels }) : json({ status: 404, message: 'Not found' }, 404);
            }
            // The relay of the ExCheck API, for the dialogs that start a checklist
            if (method === 'POST' && /^\/api\/marti\/excheck\/template\/[^/]+\/start$/.test(url.pathname)) {
                const uid = opts.startUid ?? '8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111';
                return json({ details: { uid, name: body.name, description: body.description, startTime: '2026-12-13T10:00:00.000Z', templateName: 'T', creatorUid: 'x', creatorCallsign: 'SAM', missions: [] }, columns: [], tasks: [] });
            }
            if (method === 'PUT' && /^\/api\/marti\/excheck\/checklist\/[^/]+\/mission\/[^/]+$/.test(url.pathname)) {
                return opts.missionStatus && opts.missionStatus >= 400 ? json({ status: opts.missionStatus, message: 'The Data Sync refused it' }, opts.missionStatus) : json({ status: 200, message: 'Linked' });
            }
            const one = url.pathname.match(/^\/api\/core\/event\/([^/]+)$/);
            if (one) {
                const event = events.find(e => e.id === one[1]);
                if (!event) return json({ status: 404, message: 'Event not found' }, 404);
                if (method === 'GET') return json(event);
                if (method === 'PATCH') {
                    if (event.locked) return json({ status: 403, message: 'You cannot change this Event' }, 403);
                    if (!body || typeof body.metadata !== 'object' || body.metadata === null || Array.isArray(body.metadata)) return json({ status: 400, message: 'Validation Error PATCH /core/event/:event' }, 400);
                    event.metadata = body.metadata;
                    return json(event);
                }
            }
            return json({ status: 404, message: 'Not found' }, 404);
        }),
    };
    return { relay: new ExCheckRelay(host), host, requests, events };
}
