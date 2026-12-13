import { linkedChecklists } from './eventLinks.ts';
import { dueContext, isDone, isHeading, isOverdue, taskTitle } from './model.ts';
import { RelayError } from './relay.ts';
import type ExCheckRelay from './relay.ts';

/** The setting of the rule on a Column: the Event moves there only when its checklists are complete */
export const GATE_KEY = 'excheck';

/** The most open tasks that are named for a checklist */
export const MAX_NAMED = 5;

/** A checklist of the Event that is not complete, or that could not be read */
export type GateItem = {
    uid: string;
    name: string;
    done: number;
    total: number;
    overdue: number;
    /** The tasks that are not done, those that are overdue first, at most MAX_NAMED of them */
    open: string[];
    /** How many tasks are not done, which may be more than are named */
    openCount: number;
    /** Set when the checklist could not be read: it is not known whether it is complete */
    error?: string;
};

/** Whether a Column has the rule switched on */
export function gateOn(setting: unknown): boolean {
    return !!setting && typeof setting === 'object' && (setting as { complete?: unknown }).complete === true;
}

/**
 * The checklists of an Event that are not complete. A checklist that was stopped is not counted, as it can never be completed.
 * One that cannot be read is listed with the reason, because it is not known that it is complete. The checklists are read
 * from the TAK Server now, not from what the board showed
 */
export async function incomplete(relay: ExCheckRelay, metadata: Record<string, unknown>, now: number = Date.now()): Promise<GateItem[]> {
    const items: GateItem[] = [];

    await Promise.all(linkedChecklists(metadata).map(async (uid, index) => {
        try {
            const checklist = await relay.checklist(uid);
            const context = dueContext(checklist);
            const tasks = checklist.tasks.filter(task => !isHeading(task));
            const open = tasks.filter(task => !isDone(task)).sort((a, b) => {
                const late = Number(isOverdue(b, now, context)) - Number(isOverdue(a, now, context));
                return late || a.number - b.number;
            });
            if (!open.length) return;
            items[index] = {
                uid,
                name: checklist.details.name,
                done: tasks.length - open.length,
                total: tasks.length,
                overdue: open.filter(task => isOverdue(task, now, context)).length,
                open: open.slice(0, MAX_NAMED).map(task => taskTitle(task)),
                openCount: open.length,
            };
        } catch (err) {
            if (err instanceof RelayError && err.status === 404) return;
            items[index] = {
                uid, name: 'A checklist of this Event', done: 0, total: 0, overdue: 0, open: [], openCount: 0,
                error: err instanceof Error ? err.message : String(err),
            };
        }
    }));

    return items.filter(Boolean);
}
