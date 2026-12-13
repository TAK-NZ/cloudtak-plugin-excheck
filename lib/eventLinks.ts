/**
 * The link between an Event of the Event Board and its checklists. It is kept in the metadata of the Event, under a key of
 * the plugin: `{ excheck: { checklists: [uid, ...] } }`. Everything else in the metadata is left as it is
 */
export const METADATA_KEY = 'excheck';

/** The most checklists one Event links to */
export const MAX_LINKS = 50;

const UID = /^[0-9a-zA-Z-]{8,64}$/;

/** The UIDs of the checklists an Event links to, in the order they were linked. Anything that is not a UID is left out */
export function linkedChecklists(metadata: Record<string, unknown> | undefined): string[] {
    const mine = metadata?.[METADATA_KEY];
    if (!mine || typeof mine !== 'object') return [];
    const list = (mine as { checklists?: unknown }).checklists;
    if (!Array.isArray(list)) return [];
    const out: string[] = [];
    for (const uid of list) {
        if (typeof uid === 'string' && UID.test(uid) && !out.includes(uid)) out.push(uid);
    }
    return out.slice(0, MAX_LINKS);
}

function withLinks(metadata: Record<string, unknown>, checklists: string[]): Record<string, unknown> {
    const next = { ...metadata };
    const mine = metadata[METADATA_KEY];
    const rest = mine && typeof mine === 'object' ? { ...(mine as Record<string, unknown>) } : {};
    if (checklists.length) {
        next[METADATA_KEY] = { ...rest, checklists };
    } else {
        delete rest.checklists;
        if (Object.keys(rest).length) next[METADATA_KEY] = rest;
        else delete next[METADATA_KEY];
    }
    return next;
}

/** The metadata with a checklist linked. The same metadata when it is linked already or the Event is at the limit */
export function withChecklist(metadata: Record<string, unknown>, uid: string): Record<string, unknown> {
    const current = linkedChecklists(metadata);
    if (!UID.test(uid) || current.includes(uid) || current.length >= MAX_LINKS) return metadata;
    return withLinks(metadata, [...current, uid]);
}

/** The metadata with the link to a checklist taken off, and the key of the plugin with it when nothing else is in it */
export function withoutChecklist(metadata: Record<string, unknown>, uid: string): Record<string, unknown> {
    const current = linkedChecklists(metadata);
    if (!current.includes(uid)) return metadata;
    return withLinks(metadata, current.filter(c => c !== uid));
}
/** The Events that link to a checklist */
export function eventsOf<T extends { metadata: Record<string, unknown> }>(events: T[], checklist: string): T[] {
    return events.filter(event => linkedChecklists(event.metadata).includes(checklist));
}
/**
 * The channels of an Event that a checklist is not in: people in them see the Event and not the checklist. Only the channels that
 * the user can name are compared, as the user cannot know the others
 */
export function channelGap(event: string[] | undefined, checklist: string[] | undefined): string[] {
    if (!event?.length || !checklist) return [];
    return event.filter(channel => !checklist.includes(channel));
}
