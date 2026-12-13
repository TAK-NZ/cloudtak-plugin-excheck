export const MENU_KEY = 'excheck';
export const LIST_ROUTE = 'home-menu-plugin-excheck';
export const VIEW_ROUTE = 'home-menu-plugin-excheck-view';
export const LIST_PATH = '/menu/excheck';
export const VIEW_PATH = '/menu/excheck/:uid';
export const NEW_TEMPLATE_ROUTE = 'home-menu-plugin-excheck-template-new';
export const EDIT_TEMPLATE_ROUTE = 'home-menu-plugin-excheck-template';
export const NEW_TEMPLATE_PATH = '/menu/excheck/template/new';
export const EDIT_TEMPLATE_PATH = '/menu/excheck/template/:uid';

/** The relay in the CloudTAK server */
export const RELAY_PATH = '/api/marti/excheck';

/** How often an open checklist is read again */
export const POLL_MS = 20000;
/** The TAK Server announces a change in a checklist, which is read this long after the last announcement so that a run of changes is read once */
export const PUSH_DELAY_MS = 500;
/** The tool name the TAK Server gives the Mission of a checklist */
export const TOOL = 'ExCheck';
/** The key of the tab the plugin adds to the page of a Data Sync */
export const MISSION_TAB_KEY = 'checklists';
/** The key of the tab the plugin adds to the page of an Event, and of the row on its card */
export const EVENT_TAB_KEY = 'checklists';
export const REQUEST_TIMEOUT_MS = 30000;
