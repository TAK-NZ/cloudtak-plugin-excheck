import { describe, expect, it } from 'vitest';
import { coreServer } from './coreServer.ts';
import type { FakeEvent } from './coreServer.ts';
const A = '8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111';
const many = (n: number, active = (i: number) => i % 2 === 0): FakeEvent[] => Array.from({ length: n }, (_, i) => ({ id: `e${i}`, name: `Event ${i}`, active: active(i), metadata: {} }));
describe('the Events as the relay reads them', () => {
    it('is held to the rules of the real route: the server used by these tests refuses a page of 200', async () => {
        const { host } = coreServer(many(3));
        const res = await host.fetch('https://cot.test/api/core/event?limit=200&page=0&sort=created&order=desc');
        expect(res.status).toBe(400);
        expect((await host.fetch('https://cot.test/api/core/event?limit=100&page=0&sort=created&order=desc')).status).toBe(200);
    });
    it('reads every page of up to 100, only the Events that are going on, newest first', async () => {
        const { relay, requests } = coreServer(many(230));
        const events = await relay.events();
        expect(events).toHaveLength(115);
        expect(events[0].id).toBe('e0');
        expect(requests.filter(r => r.path.startsWith('/api/core/event?')).map(r => new URL(`https://x${r.path}`).searchParams.get('page'))).toEqual(['0', '1', '2']);
    });
    it('keeps the list for a few seconds, asks once for several callers at once, and reads again when asked to', async () => {
        const { relay, requests } = coreServer(many(4));
        const listed = () => requests.filter(r => r.path.startsWith('/api/core/event?')).length;
        await Promise.all([relay.events(), relay.events(), relay.events()]);
        await relay.events();
        expect(listed()).toBe(1);
        await relay.events(true);
        expect(listed()).toBe(2);
    });
    it('reads the list again after a link is changed', async () => {
        const { relay, requests } = coreServer(many(4));
        await relay.events();
        await relay.linkEvent('e0', A, true);
        await relay.events();
        expect(requests.filter(r => r.method === 'GET' && r.path.startsWith('/api/core/event?'))).toHaveLength(2);
    });
});
describe('linking a checklist to an Event', () => {
    it('adds the link, keeps the rest of the metadata, and writes nothing when it is already so', async () => {
        const server = coreServer([{ id: 'e1', name: 'Flood', active: true, metadata: { keep: 'me' } }]);
        await server.relay.linkEvent('e1', A, true);
        expect(server.events[0].metadata).toEqual({ keep: 'me', excheck: { checklists: [A] } });
        const writes = () => server.requests.filter(r => r.method === 'PATCH').length;
        expect(writes()).toBe(1);
        await server.relay.linkEvent('e1', A, true);
        expect(writes()).toBe(1);
    });
    it('takes the link off, and the key with it when nothing else is in it', async () => {
        const server = coreServer([{ id: 'e1', name: 'Flood', active: true, metadata: { excheck: { checklists: [A] } } }]);
        await server.relay.linkEvent('e1', A, false);
        expect(server.events[0].metadata).toEqual({});
        await server.relay.linkEvent('e1', A, false);
        expect(server.requests.filter(r => r.method === 'PATCH')).toHaveLength(1);
    });
    it('reads the metadata again before it writes, so a change made by someone else is kept', async () => {
        const server = coreServer([{ id: 'e1', name: 'Flood', active: true, metadata: {} }]);
        // Someone else adds a key after the page was drawn
        server.events[0].metadata = { added: 'later' };
        await server.relay.linkEvent('e1', A, true);
        expect(server.events[0].metadata).toEqual({ added: 'later', excheck: { checklists: [A] } });
    });
    it('refuses to go past the limit of checklists of an Event, naming the Event', async () => {
        const uids = Array.from({ length: 50 }, (_, i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`);
        const server = coreServer([{ id: 'e1', name: 'Flood', active: true, metadata: { excheck: { checklists: uids } } }]);
        await expect(server.relay.linkEvent('e1', A, true, 'Flood')).rejects.toThrow('Flood has as many checklists as it can have');
        expect(server.requests.filter(r => r.method === 'PATCH')).toHaveLength(0);
    });
    it('passes on the refusal of the server', async () => {
        const server = coreServer([{ id: 'e1', name: 'Flood', active: true, metadata: {}, locked: true }]);
        await expect(server.relay.linkEvent('e1', A, true)).rejects.toMatchObject({ status: 403, message: 'You cannot change this Event' });
    });
});
describe('the channels of an Event, by name', () => {
    const groups = [{ name: 'Police', bitpos: 3 }, { name: 'FENZ', bitpos: 9 }, { name: 'Fire', bitpos: 12 }];
    it('names the channels the user is in, and leaves out the ones the user has no name for', async () => {
        const { relay } = coreServer([{ id: 'e1', name: 'Flood', active: true, metadata: {}, channels: [3, 9, 77] }], { groups });
        expect((await relay.events())[0].channelNames).toEqual(['Police', 'FENZ']);
        expect(await relay.eventChannelNames('e1')).toEqual(['Police', 'FENZ']);
    });
    it('names none when the channels cannot be read, and the Events are listed as before', async () => {
        const { relay } = coreServer([{ id: 'e1', name: 'Flood', active: true, metadata: {}, channels: [3] }]);
        const [event] = await relay.events();
        expect(event.name).toBe('Flood');
        expect(event.channelNames).toEqual([]);
    });
    it('asks for the names of the channels once for a minute', async () => {
        const { relay, requests } = coreServer([{ id: 'e1', name: 'Flood', active: true, metadata: {}, channels: [3] }], { groups });
        await relay.events();
        await relay.eventChannelNames('e1');
        await relay.channelNamesByNumber();
        expect(requests.filter(r => r.path.startsWith('/api/marti/group'))).toHaveLength(1);
    });
});
