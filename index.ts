import type { App } from 'vue';
import { defineComponent, h } from 'vue';
import type { PluginAPI, PluginInstance } from '@tak-ps/cloudtak';
import { IconChecklist } from '@tabler/icons-vue';
import ChecklistsPage from './lib/ChecklistsPage.vue';
import ChecklistPage from './lib/ChecklistPage.vue';
import MissionTab from './lib/MissionTab.vue';
import TemplateEditorPage from './lib/TemplateEditorPage.vue';
import ExCheckRelay from './lib/relay.ts';
import { host } from './lib/host.ts';
import {
    EDIT_TEMPLATE_PATH, EDIT_TEMPLATE_ROUTE, LIST_PATH, LIST_ROUTE, MENU_KEY, MISSION_TAB_KEY, NEW_TEMPLATE_PATH, NEW_TEMPLATE_ROUTE, VIEW_PATH, VIEW_ROUTE,
} from './lib/constants.ts';

/**
 * ExCheck execution checklists: a menu entry with the checklists and templates of the user's channels, and a
 * checklist to work through. The checklists are those of TAK Server's ExCheck, so ATAK and WinTAK work on the same ones.
 */
export default class ExCheckPlugin implements PluginInstance {
    api: PluginAPI;
    relay: ExCheckRelay;

    constructor(api: PluginAPI) {
        this.api = api;
        this.relay = new ExCheckRelay(host);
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
            component: { render: () => h(TemplateEditorPage, { relay: this.relay }) },
        }, 'home-menu');
        this.api.routes.add({
            path: EDIT_TEMPLATE_PATH,
            name: EDIT_TEMPLATE_ROUTE,
            component: { render: () => h(TemplateEditorPage, { relay: this.relay }) },
        }, 'home-menu');
        this.api.routes.add({
            path: VIEW_PATH,
            name: VIEW_ROUTE,
            component: { render: () => h(ChecklistPage, { api: this.api, relay: this.relay }) },
        }, 'home-menu');
    }

    async enable(): Promise<void> {
        this.addRoutes();
        this.addMissionTab();

        this.api.menu.add({
            key: MENU_KEY,
            label: 'Checklists',
            route: LIST_ROUTE,
            tooltip: 'Checklists',
            description: 'Execution checklists shared with ATAK and WinTAK',
            icon: IconChecklist,
        });
    }

    // The tab on the page of a Data Sync lists the checklists linked to it, and starts and links them
    private addMissionTab(): void {
        const { api, relay } = this;
        this.api.missionTabs.add({
            key: MISSION_TAB_KEY,
            label: 'Checklists',
            icon: IconChecklist,
            component: defineComponent({
                name: 'ExCheckMissionTab',
                props: { mission: { type: Object, required: true } },
                setup: props => () => h(MissionTab, { api, relay, mission: props.mission as { guid: string; name: string; tool?: string } }),
            }),
        });
    }
    async disable(): Promise<void> {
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
