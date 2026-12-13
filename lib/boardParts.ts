import { h } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { IconChecklist } from '@tabler/icons-vue';
import EventCardRow from './EventCardRow.vue';
import EventSection from './EventSection.vue';
import EventTab from './EventTab.vue';
import GateDialog from './GateDialog.vue';
import GateSetting from './GateSetting.vue';
import { linkedChecklists } from './eventLinks.ts';
import { GATE_KEY, gateOn, incomplete } from './gate.ts';
import { wrap } from './wrap.ts';
import { EVENT_TAB_KEY, TOOL } from './constants.ts';
import type ExCheckRelay from './relay.ts';
import type ProgressStore from './progressStore.ts';
type EventProp = { id: string; name: string; active: boolean; metadata: Record<string, unknown>; editable: boolean };
/**
 * The tab on the page of an Event of the Event Board, and the progress on its card. Both come from the checklists the Event links
 * to, which are kept in its metadata. Used by the app and by the Event Board page. Returns what takes them off again
 */
export function addEventParts(api: PluginAPI, relay: ExCheckRelay, progress: ProgressStore): () => void {
    api.eventTabs.add({
        key: EVENT_TAB_KEY,
        label: 'Checklists',
        icon: IconChecklist,
        count: event => linkedChecklists(event.metadata).length,
        component: wrap<EventProp>('ExCheckEventTab', 'event', (event, { refresh }) => h(EventTab, { api, relay, event, refresh })),
    });
    // The same list in the Details tab, which is the first thing seen on an Event, with the buttons to start and link
    let removeSection = (): void => undefined;
    try {
        api.eventSections.add({
            key: EVENT_TAB_KEY,
            component: wrap<EventProp>('ExCheckEventSection', 'event', (event, { refresh }) => h(EventSection, { api, relay, event, refresh })),
        });
        removeSection = () => api.eventSections.remove(EVENT_TAB_KEY);
    } catch (err) {
        console.warn('[excheck] This CloudTAK cannot add a section to the Details of an Event', err);
    }
    api.eventCardRows.add({
        key: EVENT_TAB_KEY,
        match: event => linkedChecklists(event.metadata).length > 0,
        component: wrap<EventProp>('ExCheckEventCardRow', 'event', event => h(EventCardRow, { store: progress, event })),
    });
    // An announcement makes the cards read the progress of that checklist again
    const push = api.missions.changes(TOOL).subscribe(change => progress.invalidate(change.name));
    return () => {
        push.unsubscribe();
        for (const remove of [() => api.eventTabs.remove(EVENT_TAB_KEY), () => api.eventCardRows.remove(EVENT_TAB_KEY), removeSection]) {
            try {
                remove();
            } catch {
                // Already removed
            }
        }
    };
}
/** A Column can say that an Event moves there only when its checklists are complete. Returns what takes the rule off again */
export function addColumnRule(api: PluginAPI, relay: ExCheckRelay): () => void {
    api.boardColumnRules.add({
        key: GATE_KEY,
        settings: GateSetting,
        check: async ({ event, setting }) => {
            if (!gateOn(setting)) return undefined;
            // The links as the Event has them now, the board may have been drawn before one was added
            const metadata = await relay.eventMetadata(event.id).catch(() => event.metadata);
            const items = await incomplete(relay, metadata);
            if (!items.length) return undefined;
            return { title: 'Finish the checklist first', component: GateDialog, props: { items, api, relay } };
        },
    });
    return () => {
        try {
            api.boardColumnRules.remove(GATE_KEY);
        } catch {
            // Already removed
        }
    };
}
