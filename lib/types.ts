/** The model of the relay (`/api/marti/excheck`): the ExCheck XML of TAK Server as JSON */

export type TaskStatus = 'Pending' | 'Complete' | 'Complete (late)' | 'Late';
export type ColumnType = 'ShortString' | 'LongString' | 'Integer' | 'ActualTime' | 'RelativeTime' | 'List';

export interface ChecklistColumn {
    name: string;
    type: ColumnType;
    width: number;
    bgColor: string;
    textColor: string;
    editable: boolean;
    items: string[];
}

export interface ChecklistTask {
    uid: string;
    number: number;
    lineBreak: boolean;
    lineBreakText?: string;
    bgColor: string;
    values: string[];
    status?: TaskStatus;
    customStatus?: string;
    completeBy?: string;
    completeDTG?: string;
    notes?: string;
    dueRelativeTime?: string;
    dueDTG?: string;
}

export interface ChecklistDetails {
    uid: string;
    name: string;
    description: string;
    startTime: string;
    templateName: string;
    creatorUid: string;
    creatorCallsign: string;
    missions: string[];
}

export interface Checklist {
    details: ChecklistDetails;
    columns: ChecklistColumn[];
    tasks: ChecklistTask[];
}

export interface TemplateListItem {
    uid: string;
    name: string;
    description: string;
    creator: string;
    created: string;
    /** The channels the template was stored in. Missing for a template made elsewhere: the TAK Server does not say which channels a file is in */
    channels?: string[];
}
export interface ChecklistProgress {
    uid: string;
    name: string;
    total: number;
    done: number;
    overdue: number;
    read: string;
    /** The Data Syncs the checklist itself says it is linked to */
    missions: string[];
}

/** What the plugin needs from the app: the server address, the session token and `fetch` */
export interface Host {
    origin(): string;
    token(): Promise<string | undefined>;
    fetch(input: string, init?: RequestInit): Promise<Response>;
}

/** A Data Sync the user is subscribed to */
export interface DataSyncChoice {
    guid: string;
    name: string;
    writable: boolean;
}
/** An Event of the Event Board, as far as linking a checklist to it needs */
export interface EventChoice {
    id: string;
    name: string;
    active: boolean;
    metadata: Record<string, unknown>;
    /** The channels the Event is shared with, by the name that the user knows each by. A channel the user is not in has no name here */
    channelNames?: string[];
}
