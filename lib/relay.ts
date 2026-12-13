import { RELAY_PATH, REQUEST_TIMEOUT_MS } from './constants.ts';
import { MAX_LINKS, linkedChecklists, withChecklist, withoutChecklist } from './eventLinks.ts';
import type { Checklist, ChecklistDetails, ChecklistProgress, ChecklistTask, EventChoice, Host, TemplateListItem } from './types.ts';

/** A failed request to the relay. `status` is the HTTP status, 0 when the server could not be reached */
export class RelayError extends Error {
    status: number;

    constructor(status: number, message: string) {
        super(message);
        this.name = 'RelayError';
        this.status = status;
    }
}

type Options = {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    signal?: AbortSignal;
};

/** The relay's answer to a start, create or template request that carries a UID */
type UidAnswer = { uid: string };

/** The names of channels given by number, leaving out those the user has no name for */
function namesOf(channels: unknown, names: Map<number, string>): string[] {
    if (!Array.isArray(channels)) return [];
    const out: string[] = [];
    for (const number of channels) {
        const name = typeof number === 'number' ? names.get(number) : undefined;
        if (name && !out.includes(name)) out.push(name);
    }
    return out;
}
export default class ExCheckRelay {
    host: Host;

    constructor(host: Host) {
        this.host = host;
    }

    /** A request to the relay, `path` is below the relay's own path */
    request<T>(path: string, opts: Options = {}): Promise<T> {
        return this.send<T>(`${RELAY_PATH}${path}`, opts);
    }

    /** A request to the CloudTAK server, `path` is the whole path */
    async send<T>(path: string, opts: Options = {}): Promise<T> {
        const token = await this.host.token();
        if (!token) throw new RelayError(401, 'You are not signed in');

        const ctl = new AbortController();
        const timer = setTimeout(() => ctl.abort(), REQUEST_TIMEOUT_MS);
        // A signal that was aborted while the token was being read never fires its event
        if (opts.signal?.aborted) ctl.abort();
        else opts.signal?.addEventListener('abort', () => ctl.abort(), { once: true });

        const headers: Record<string, string> = {
            Authorization: `Bearer ${token}`,
            Accept: 'application/json',
        };
        if (opts.body !== undefined) headers['Content-Type'] = 'application/json';

        let res: Response;
        try {
            res = await this.host.fetch(`${this.host.origin()}${path}`, {
                method: opts.method || 'GET',
                headers,
                body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
                signal: ctl.signal,
            });
        } catch (err) {
            if (opts.signal?.aborted) throw err;
            throw new RelayError(0, ctl.signal.aborted ? 'The server took too long to answer' : 'The server could not be reached');
        } finally {
            clearTimeout(timer);
        }

        if (!res.ok) {
            let message = `The request failed (${res.status})`;
            try {
                const body = await res.json() as { message?: unknown };
                if (typeof body.message === 'string' && body.message) message = body.message;
            } catch {
                // The answer was not JSON, the status says enough
            }
            throw new RelayError(res.status, message);
        }

        return await res.json() as T;
    }

    // The metadata of an Event of the Event Board, where the checklists of the Event are kept
    async eventMetadata(event: string): Promise<Record<string, unknown>> {
        const body = await this.send<{ metadata?: Record<string, unknown> }>(`/api/core/event/${encodeURIComponent(event)}`);
        return body.metadata && typeof body.metadata === 'object' ? body.metadata : {};
    }

    private eventsKept?: { at: number; value: EventChoice[] };
    private eventsAsking?: Promise<EventChoice[]>;
    /**
     * The Events that are going on, newest first, with their metadata: the links to checklists are in it. The list is kept for a few
     * seconds, so that a page that shows the Event of every checklist asks once, and it is read again after a link is changed here
     */
    events(force = false): Promise<EventChoice[]> {
        if (!force && this.eventsKept && Date.now() - this.eventsKept.at < 15000) return Promise.resolve(this.eventsKept.value);
        if (!force && this.eventsAsking) return this.eventsAsking;
        const asking = this.readEvents().then((value) => {
            this.eventsKept = { at: Date.now(), value };
            return value;
        }).finally(() => {
            if (this.eventsAsking === asking) this.eventsAsking = undefined;
        });
        this.eventsAsking = asking;
        return asking;
    }
    /**
     * Link a checklist to an Event, or take the link off. The metadata of the Event is read again first, so that what someone else
     * changed in it is kept. Nothing is written when it is already as asked
     */
    async linkEvent(event: string, checklist: string, on: boolean, name = 'The Event'): Promise<void> {
        const current = await this.eventMetadata(event);
        const has = linkedChecklists(current).includes(checklist);
        if (on === has) return;
        if (on && linkedChecklists(current).length >= MAX_LINKS) throw new Error(`${name} has as many checklists as it can have`);
        await this.setEventMetadata(event, on ? withChecklist(current, checklist) : withoutChecklist(current, checklist));
    }
    private groupsKept?: { at: number; value: Map<number, string> };
    /**
     * The names of the channels the user is in, by the number the Events keep them by. Kept for a minute. Empty when they cannot be read,
     * which leaves the channels of an Event unnamed
     */
    async channelNamesByNumber(): Promise<Map<number, string>> {
        if (this.groupsKept && Date.now() - this.groupsKept.at < 60000) return this.groupsKept.value;
        const value = new Map<number, string>();
        try {
            const body = await this.send<{ data?: Array<{ name?: unknown; bitpos?: unknown }> }>('/api/marti/group?useCache=true');
            for (const group of body.data ?? []) {
                if (typeof group.name === 'string' && typeof group.bitpos === 'number') value.set(group.bitpos, group.name);
            }
        } catch {
            return value;
        }
        this.groupsKept = { at: Date.now(), value };
        return value;
    }
    /** The names of the channels an Event is shared with, those that the user is in */
    async eventChannelNames(event: string): Promise<string[]> {
        const [body, names] = await Promise.all([
            this.send<{ channels?: unknown }>(`/api/core/event/${encodeURIComponent(event)}`),
            this.channelNamesByNumber(),
        ]);
        return namesOf(body.channels, names);
    }
    private async readEvents(): Promise<EventChoice[]> {
        const names = await this.channelNamesByNumber();
        // The server allows at most 100 to a page. Ended Events are in the list too, so a few pages are read, newest first
        const pages = 5;
        const size = 100;
        const out: EventChoice[] = [];
        for (let page = 0; page < pages; page++) {
            const body = await this.send<{ items?: Array<Partial<EventChoice> & { channels?: unknown }> }>(`/api/core/event?limit=${size}&page=${page}&sort=created&order=desc`);
            const items = body.items ?? [];
            for (const item of items) {
                if (typeof item.id !== 'string' || typeof item.name !== 'string' || item.active === false) continue;
                out.push({
                    id: item.id,
                    name: item.name,
                    active: true,
                    metadata: item.metadata && typeof item.metadata === 'object' ? item.metadata : {},
                    channelNames: namesOf(item.channels, names),
                });
            }
            if (items.length < size) break;
        }
        return out;
    }
    async setEventMetadata(event: string, metadata: Record<string, unknown>): Promise<void> {
        await this.send(`/api/core/event/${encodeURIComponent(event)}`, { method: 'PATCH', body: { metadata } });
        this.eventsKept = undefined;
    }

    // Checklists

    async active(): Promise<ChecklistDetails[]> {
        return (await this.request<{ items: ChecklistDetails[] }>('/checklist')).items;
    }

    checklist(uid: string, signal?: AbortSignal): Promise<Checklist> {
        return this.request(`/checklist/${encodeURIComponent(uid)}`, { signal });
    }

    progress(uid: string): Promise<ChecklistProgress> {
        return this.request(`/checklist/${encodeURIComponent(uid)}/progress`);
    }

    task(checklist: string, uid: string): Promise<ChecklistTask> {
        return this.request(`/checklist/${encodeURIComponent(checklist)}/task/${encodeURIComponent(uid)}`);
    }

    /** Add a task or replace one. The TAK Server keeps the whole task as sent and the last write wins */
    async putTask(checklist: string, task: ChecklistTask): Promise<{ created: boolean }> {
        return await this.request(`/checklist/${encodeURIComponent(checklist)}/task/${encodeURIComponent(task.uid)}`, {
            method: 'PUT',
            body: task,
        });
    }

    async deleteTask(checklist: string, uid: string): Promise<void> {
        await this.request(`/checklist/${encodeURIComponent(checklist)}/task/${encodeURIComponent(uid)}`, { method: 'DELETE' });
    }

    /** Stop a checklist. The TAK Server deletes it and its tasks and keeps no archive */
    async stop(uid: string): Promise<void> {
        await this.request(`/checklist/${encodeURIComponent(uid)}`, { method: 'DELETE' });
    }

    async link(checklist: string, mission: string, password?: string): Promise<void> {
        await this.request(`/checklist/${encodeURIComponent(checklist)}/mission/${encodeURIComponent(mission)}`, {
            method: 'PUT',
            body: password ? { password } : {},
        });
    }

    async unlink(checklist: string, mission: string): Promise<void> {
        await this.request(`/checklist/${encodeURIComponent(checklist)}/mission/${encodeURIComponent(mission)}`, { method: 'DELETE' });
    }

    // Templates

    async templates(): Promise<TemplateListItem[]> {
        return (await this.request<{ items: TemplateListItem[] }>('/template')).items;
    }

    template(uid: string): Promise<Checklist> {
        return this.request(`/template/${encodeURIComponent(uid)}`);
    }

    /** Start a checklist from a template */
    /** `channels` are the channels that can see the checklist. Without them it is visible to all of the user's channels */
    start(template: string, body: { name: string; description: string; startTime?: string; channels?: string[] }): Promise<Checklist> {
        return this.request(`/template/${encodeURIComponent(template)}/start`, { method: 'POST', body });
    }

    // The channels of a checklist, and Data Syncs by name
    async channels(checklist: string): Promise<string[]> {
        return (await this.request<{ channels: string[] }>(`/checklist/${encodeURIComponent(checklist)}/channels`)).channels;
    }

    async setChannels(checklist: string, channels: string[]): Promise<string[]> {
        return (await this.request<{ channels: string[] }>(`/checklist/${encodeURIComponent(checklist)}/channels`, {
            method: 'PUT',
            body: { channels },
        })).channels;
    }

    /** A Data Sync by name: its GUID, which opens it in the app, and the UIDs of the checklists linked to it */
    dataSync(name: string): Promise<{ guid: string; name: string; checklists: string[] }> {
        return this.request(`/datasync/${encodeURIComponent(name)}`);
    }

    /** `channels` are the channels that can see the template. Without them it is visible to all of the user's channels */
    async createTemplate(template: Checklist, channels?: string[]): Promise<string> {
        return (await this.request<UidAnswer>('/template', { method: 'POST', body: { template, channels } })).uid;
    }

    /** The channels a template was stored in, or undefined when that is not known (a template made elsewhere) */
    async templateChannels(uid: string): Promise<string[] | undefined> {
        return (await this.request<{ channels?: string[] }>(`/template/${encodeURIComponent(uid)}/channels`)).channels;
    }
    /** `channels` are the channels that can see the template. Without them it is visible to all of the user's channels */
    async createTemplateFromCSV(csv: string, name: string, description: string, channels?: string[]): Promise<string> {
        return (await this.request<UidAnswer>('/template/csv', { method: 'POST', body: { csv, name, description, channels } })).uid;
    }

    async deleteTemplate(uid: string): Promise<void> {
        await this.request(`/template/${encodeURIComponent(uid)}`, { method: 'DELETE' });
    }
}
