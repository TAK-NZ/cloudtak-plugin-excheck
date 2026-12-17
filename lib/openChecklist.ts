import type { Router } from 'vue-router';
import { VIEW_PATH, VIEW_ROUTE } from './constants.ts';
import { openOnMap } from './map-link.ts';
/**
 * Go to a page of the app. The Event Board page has no such pages, so there the page opens in the app: in the map tab that is
 * already open when there is one, in a new tab when there is not. Whether the page is known is asked of the router, which on the
 * board page has the route of the board only. Returns where it went: `here`, `reused` (a map tab that was open) or `opened` (a new tab)
 */
export async function openInApp(router: Router, path: string): Promise<'here' | 'reused' | 'opened'> {
    if (router.resolve(path).matched.length > 0) {
        void router.push(path);
        return 'here';
    }
    return openOnMap(path);
}
/**
 * Open a checklist. In the app that is the page of the plugin. The Event Board page has no such page, so there the checklist
 * opens in the app, in a map tab that is open or in a new one
 */
export async function openChecklist(router: Router, uid: string): Promise<'here' | 'reused' | 'opened'> {
    if (router.hasRoute(VIEW_ROUTE)) {
        void router.push({ name: VIEW_ROUTE, params: { uid } });
        return 'here';
    }
    return openOnMap(VIEW_PATH.replace(':uid', encodeURIComponent(uid)));
}
