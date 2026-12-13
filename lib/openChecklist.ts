import type { Router } from 'vue-router';
import { VIEW_PATH, VIEW_ROUTE } from './constants.ts';
/**
 * Open a checklist. In the app that is the page of the plugin. The Event Board page has no such page, so there the checklist
 * opens in the app, in a new tab
 */
export function openChecklist(router: Router, uid: string): void {
    if (router.hasRoute(VIEW_ROUTE)) {
        void router.push({ name: VIEW_ROUTE, params: { uid } });
        return;
    }
    window.open(VIEW_PATH.replace(':uid', encodeURIComponent(uid)), '_blank', 'noopener');
}
