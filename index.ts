import type { App } from 'vue';
import { h } from 'vue';
import type { PluginAPI, PluginInstance } from '@tak-ps/cloudtak';
import { IconChecklist } from '@tabler/icons-vue';
import ChecklistsPage from './lib/ChecklistsPage.vue';
import ChecklistPage from './lib/ChecklistPage.vue';
import EventCardRow from './lib/EventCardRow.vue';
import EventTab from './lib/EventTab.vue';
import GateDialog from './lib/GateDialog.vue';
import GateSetting from './lib/GateSetting.vue';
import MissionTab from './lib/MissionTab.vue';
import TemplateEditorPage from './lib/TemplateEditorPage.vue';
import ExCheckRelay from './lib/relay.ts';
import ProgressStore from './lib/progressStore.ts';
import { linkedChecklists } from './lib/eventLinks.ts';
import { GATE_KEY, gateOn, incomplete } from './lib/gate.ts';
import { host } from './lib/host.ts';
import { wrap } from './lib/wrap.ts';
import {
    EDIT_TEMPLATE_PATH, EDIT_TEMPLATE_ROUTE, EVENT_TAB_KEY, LIST_PATH, LIST_ROUTE, MENU_KEY, MISSION_TAB_KEY, NEW_TEMPLATE_PATH, NEW_TEMPLATE_ROUTE, TOOL, VIEW_PATH, VIEW_ROUTE,
} from './lib/constants.ts';

/**
 * ExCheck execution checklists: a menu entry with the checklists and templates of the user's channels, and a
 * checklist to work through. The checklists are those of TAK Server's ExCheck, so ATAK and WinTAK work on the same ones.
 */
export default class ExCheckPlugin implements PluginInstance {
    api: PluginAPI;
    relay: ExCheckRelay;
    progress: ProgressStore;
    private stopPush?: () => void;

    constructor(api: PluginAPI) {
        this.api = api;
        this.relay = new ExCheckRelay(host);
        this.progress = new ProgressStore(this.relay);
        // Before the map has loaded, so that a link to a checklist resolves when the app starts on it
        this.addRoutes();
    }

    static async install(app: App, api: PluginAPI): Promise<PluginInstance> {
        void app;
        return new ExCheckPlugin(api);
    }

    // The host keeps a route once it is added and ignores a second add of the same name, so the routes are removed in
    // disable() and added again in enable(): a reloaded bundle is then not served by the components of the old one
    private addRoutes(): void {
        this.api.routes.add({
            path: LIST_PATH,
            name: LIST_ROUTE,
            component: { render: () => h(ChecklistsPage, { api: this.api, relay: this.relay }) },
        }, 'home-menu');

        // The template routes are longer than the checklist one, so a template is never taken for a checklist UID
        this.api.routes.add({
            path: NEW_TEMPLATE_PATH,
            name: NEW_TEMPLATE_ROUTE,
            component: { render: () => h(TemplateEditorPage, { api: this.api, relay: this.relay }) },
        }, 'home-menu');
        this.api.routes.add({
            path: EDIT_TEMPLATE_PATH,
            name: EDIT_TEMPLATE_ROUTE,
            component: { render: () => h(TemplateEditorPage, { api: this.api, relay: this.relay }) },
        }, 'home-menu');
        this.api.routes.add({
            path: VIEW_PATH,
            name: VIEW_ROUTE,
            component: { render: () => h(ChecklistPage, { api: this.api, relay: this.relay }) },
        }, 'home-menu');
    }

    async enable(): Promise<void> {
        this.addRoutes();

        this.api.menu.add({
            key: MENU_KEY,
            label: 'Checklists',
            route: LIST_ROUTE,
            tooltip: 'Checklists',
            description: 'Execution checklists shared with ATAK and WinTAK',
            icon: IconChecklist,
        });

        // Each of these needs a part of the app that an older CloudTAK does not have. The plugin works without it
        this.optional('the tab on a Data Sync', () => this.addMissionTab());
        this.optional('the tab and card row of an Event', () => this.addEventParts());
        this.optional('the rule of a Column', () => this.addColumnRule());
    }

    private optional(what: string, add: () => void): void {
        try {
            add();
        } catch (err) {
            console.warn(`[excheck] This CloudTAK cannot add ${what}`, err);
        }
    }

    // The tab on the page of a Data Sync lists the checklists linked to it, and starts and links them
    private addMissionTab(): void {
        const { api, relay } = this;
        this.api.missionTabs.add({
            key: MISSION_TAB_KEY,
            label: 'Checklists',
            icon: IconChecklist,
            component: wrap<{ guid: string; name: string; tool?: string }>('ExCheckMissionTab', 'mission', mission => h(MissionTab, { api, relay, mission })),
        });
    }
    // The tab on the page of an Event of the Event Board, and the progress on its card. Both come from the checklists the
    // Event links to, which are kept in its metadata
    private addEventParts(): void {
        const { api, relay, progress } = this;
        type EventProp = { id: string; name: string; active: boolean; metadata: Record<string, unknown>; editable: boolean };
        this.api.eventTabs.add({
            key: EVENT_TAB_KEY,
            label: 'Checklists',
            icon: IconChecklist,
            component: wrap<EventProp>('ExCheckEventTab', 'event', event => h(EventTab, { api, relay, event })),
        });
        this.api.eventCardRows.add({
            key: EVENT_TAB_KEY,
            match: event => linkedChecklists(event.metadata).length > 0,
            component: wrap<EventProp>('ExCheckEventCardRow', 'event', event => h(EventCardRow, { store: progress, event })),
        });
        // An announcement makes the cards read the progress of that checklist again
        const push = this.api.missions.changes(TOOL).subscribe(change => progress.invalidate(change.name));
        this.stopPush = () => push.unsubscribe();
    }
    // A Column can say that an Event moves there only when its checklists are complete
    private addColumnRule(): void {
        const { relay } = this;
        this.api.boardColumnRules.add({
            key: GATE_KEY,
            settings: GateSetting,
            check: async ({ event, setting }) => {
                if (!gateOn(setting)) return undefined;
                // The links as the Event has them now, the board may have been drawn before one was added
                const metadata = await relay.eventMetadata(event.id).catch(() => event.metadata);
                const items = await incomplete(relay, metadata);
                if (!items.length) return undefined;
                return { title: 'Finish the checklist first', component: GateDialog, props: { items } };
            },
        });
    }

    async disable(): Promise<void> {
        this.stopPush?.();
        this.stopPush = undefined;
        for (const remove of [
            () => this.api.eventTabs.remove(EVENT_TAB_KEY),
            () => this.api.eventCardRows.remove(EVENT_TAB_KEY),
            () => this.api.boardColumnRules.remove(GATE_KEY),
        ]) {
            try {
                remove();
            } catch {
                // Already removed
            }
        }
        try {
            this.api.missionTabs.remove(MISSION_TAB_KEY);
        } catch {
            // Already removed
        }
        try {
            this.api.menu.remove(MENU_KEY);
        } catch {
            // Already removed
        }

        for (const name of [VIEW_ROUTE, EDIT_TEMPLATE_ROUTE, NEW_TEMPLATE_ROUTE, LIST_ROUTE]) {
            try {
                this.api.router.removeRoute(name);
            } catch {
                // Already removed
            }
        }
    }
}
