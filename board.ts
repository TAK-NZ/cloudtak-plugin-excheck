import type { App } from 'vue';
import type { PluginAPI, PluginInstance } from '@tak-ps/cloudtak';
import ExCheckRelay from './lib/relay.ts';
import ProgressStore from './lib/progressStore.ts';
import { addColumnRule, addEventParts } from './lib/boardParts.ts';
import { useHostTime } from './lib/hostTime.ts';
import { host } from './lib/host.ts';
/**
 * The part of the plugin that runs on the Event Board page, which has no map and no menu: the Checklists tab of an Event, the
 * progress on its card and the rule of a Column. The checklists themselves are worked on in the app
 */
export default class ExCheckBoardPlugin implements PluginInstance {
    api: PluginAPI;
    relay: ExCheckRelay;
    progress: ProgressStore;
    private undo: Array<() => void> = [];
    constructor(api: PluginAPI) {
        this.api = api;
        this.relay = new ExCheckRelay(host);
        this.progress = new ProgressStore(this.relay);
    }
    static async install(app: App, api: PluginAPI): Promise<PluginInstance> {
        void app;
        useHostTime(api);
        return new ExCheckBoardPlugin(api);
    }
    async enable(): Promise<void> {
        // Each is added on its own, so that a CloudTAK without one of them still gets the other
        for (const add of [
            () => addEventParts(this.api, this.relay, this.progress),
            () => addColumnRule(this.api, this.relay),
        ]) {
            try {
                this.undo.push(add());
            } catch (err) {
                console.warn('[excheck] This CloudTAK cannot add a part of the Event Board', err);
            }
        }
    }
    async disable(): Promise<void> {
        for (const undo of this.undo.splice(0)) undo();
    }
}
