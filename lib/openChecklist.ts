import type { Router } from 'vue-router';
import { VIEW_PATH, VIEW_ROUTE } from './constants.ts';
/**
 * Go to a page of the app. The Event Board page has no such pages, so there the page opens in the app, in a new tab. Whether the
 * page is known is asked of the router, which on the board page has the route of the board only
 */
export function openInApp(router: Router, path: string): void {
    if (router.resolve(path).matched.length > 0) {
        void router.push(path);
        return;
    }
    window.open(path, '_blank', 'noopener');
}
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
