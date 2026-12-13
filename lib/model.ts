import type { Checklist, ChecklistColumn, ChecklistProgress, ChecklistTask } from './types.ts';

/** Pure functions over the checklist model: what is done, what is late, and the changes a user makes to a task */

export type Filter = 'all' | 'open' | 'overdue' | 'done';

export function isHeading(task: ChecklistTask): boolean {
    return task.lineBreak;
}

export function isDone(task: ChecklistTask): boolean {
    return task.status === 'Complete' || task.status === 'Complete (late)';
}

/** What a due time that is relative to the start of the checklist is worked out from */
export type DueContext = { columns: ChecklistColumn[]; startTime: string };

export function dueContext(checklist: Checklist): DueContext {
    return { columns: checklist.columns, startTime: checklist.details.startTime };
}

/**
 * A time after the start of the checklist, in milliseconds: `00:30`, `1:05`, `01:30:15`, `T+00:30` or `+00:30` (hours and
 * minutes, seconds optional), or `30m`, `2h`, `1h30m`. Undefined for anything else, which includes a time before the start
 */
export function parseOffset(value: string | undefined): number | undefined {
    const text = (value ?? '').trim();
    if (!text) return undefined;

    const clock = /^(?:T\s*)?\+?(\d{1,3}):([0-5]\d)(?::([0-5]\d))?$/i.exec(text);
    if (clock) return ((Number(clock[1]) * 60 + Number(clock[2])) * 60 + Number(clock[3] ?? 0)) * 1000;

    const units = /^(?:T\s*)?\+?(?:(\d{1,3})\s*h(?:ours?|rs?)?)?\s*(?:(\d{1,4})\s*m(?:in(?:ute)?s?)?)?$/i.exec(text);
    if (units && (units[1] !== undefined || units[2] !== undefined)) {
        return (Number(units[1] ?? 0) * 60 + Number(units[2] ?? 0)) * 60000;
    }

    return undefined;
}

/**
 * The due time of a task in milliseconds, undefined when it has none. An absolute `dueDTG` is used as it is. Otherwise
 * the first column of the type RelativeTime that holds a time after the start gives the due time as that long after the
 * start of the checklist. `dueRelativeTime` is not used: how the ExCheck clients write it is not confirmed
 */
export function dueAt(task: ChecklistTask, context?: DueContext): number | undefined {
    if (task.dueDTG) {
        const due = Date.parse(task.dueDTG);
        if (!Number.isNaN(due)) return due;
    }

    if (!context) return undefined;
    const start = Date.parse(context.startTime);
    if (Number.isNaN(start)) return undefined;

    for (let i = 0; i < context.columns.length; i++) {
        if (context.columns[i].type !== 'RelativeTime') continue;
        const offset = parseOffset(task.values[i]);
        if (offset !== undefined) return start + offset;
    }

    return undefined;
}

/** How long until a due time, or how long ago it passed: `12 min`, `1 h 05 min`, `2 days`, `less than a minute` */
export function span(ms: number): string {
    const minutes = Math.floor(Math.abs(ms) / 60000);
    if (minutes < 1) return 'less than a minute';
    if (minutes < 60) return `${minutes} min`;
    if (minutes < 48 * 60) return `${Math.floor(minutes / 60)} h ${String(minutes % 60).padStart(2, '0')} min`;
    return `${Math.floor(minutes / 1440)} days`;
}

/** When a task is due, for the card of a task: `due 10:40, in 12 min`, `due 10:40, 3 min ago`, or only the time when it is done */
export function dueLabel(at: number, now: number, done: boolean): string {
    const iso = new Date(at).toISOString();
    const stamp = new Date(at).toDateString() === new Date(now).toDateString() ? clock(iso) : when(iso);
    if (done) return `due ${stamp}`;
    return at >= now ? `due ${stamp}, in ${span(at - now)}` : `due ${stamp}, ${span(now - at)} ago`;
}

/**
 * A task that is not done and is either marked `Late` or past its due time
 */
export function isOverdue(task: ChecklistTask, now: number = Date.now(), context?: DueContext): boolean {
    if (isHeading(task) || isDone(task)) return false;
    if (task.status === 'Late') return true;
    const due = dueAt(task, context);
    return due !== undefined && due < now;
}

export function progressOf(checklist: Checklist, now: number = Date.now()): Pick<ChecklistProgress, 'total' | 'done' | 'overdue'> {
    const context = dueContext(checklist);
    let total = 0;
    let done = 0;
    let overdue = 0;

    for (const task of checklist.tasks) {
        if (isHeading(task)) continue;
        total++;
        if (isDone(task)) done++;
        else if (isOverdue(task, now, context)) overdue++;
    }

    return { total, done, overdue };
}

export function matches(task: ChecklistTask, filter: Filter, now: number = Date.now(), context?: DueContext): boolean {
    if (filter === 'all') return true;
    if (filter === 'done') return isDone(task);
    if (filter === 'overdue') return isOverdue(task, now, context);
    return !isDone(task);
}

export function filterCounts(checklist: Checklist, now: number = Date.now()): Record<Filter, number> {
    const tasks = checklist.tasks.filter(task => !isHeading(task));
    const context = dueContext(checklist);
    return {
        all: tasks.length,
        open: tasks.filter(task => matches(task, 'open', now, context)).length,
        overdue: tasks.filter(task => matches(task, 'overdue', now, context)).length,
        done: tasks.filter(task => matches(task, 'done', now, context)).length,
    };
}

export type Section = {
    key: string;
    /** Text of the heading row that opens the section, undefined for tasks before the first heading */
    heading?: string;
    tasks: ChecklistTask[];
};

/** The tasks in order, grouped under the heading rows (the `lineBreak` tasks) that open each group */
export function sections(checklist: Checklist, filter: Filter = 'all', now: number = Date.now()): Section[] {
    const ordered = [...checklist.tasks].sort((a, b) => a.number - b.number);
    const context = dueContext(checklist);
    const out: Section[] = [];
    let current: Section | undefined;

    for (const task of ordered) {
        if (isHeading(task)) {
            current = { key: task.uid || `heading-${out.length}`, heading: headingText(task), tasks: [] };
            out.push(current);
            continue;
        }

        if (!matches(task, filter, now, context)) continue;

        if (!current) {
            current = { key: 'start', tasks: [] };
            out.push(current);
        }
        current.tasks.push(task);
    }

    // A heading with nothing under it is only shown when nothing is filtered out
    return filter === 'all' ? out : out.filter(section => section.tasks.length > 0);
}

export function headingText(task: ChecklistTask): string {
    return (task.lineBreakText || task.values.find(value => value.trim() !== '') || '').trim();
}

export function taskTitle(task: ChecklistTask): string {
    return task.values[0] || '(no text)';
}

/** The values after the first column that are not blank, with the name of their column */
export function taskDetails(task: ChecklistTask, columns: ChecklistColumn[]): Array<{ name: string; value: string }> {
    const out: Array<{ name: string; value: string }> = [];
    for (let i = 1; i < task.values.length; i++) {
        if (task.values[i].trim() === '') continue;
        // A time after the start is shown as when the task is due, not as the text that gave it
        if (columns[i]?.type === 'RelativeTime' && parseOffset(task.values[i]) !== undefined) continue;
        out.push({ name: columns[i]?.name || `Column ${i + 1}`, value: task.values[i] });
    }
    return out;
}

/** The task as the user completed it, now. A task that is late or past its due time is `Complete (late)` */
export function completeTask(task: ChecklistTask, callsign: string, now: Date = new Date(), context?: DueContext): ChecklistTask {
    const late = isOverdue(task, now.getTime(), context);
    return {
        ...task,
        status: late ? 'Complete (late)' : 'Complete',
        completeBy: callsign,
        completeDTG: now.toISOString(),
    };
}

export function reopenTask(task: ChecklistTask): ChecklistTask {
    const next: ChecklistTask = { ...task, status: 'Pending' };
    delete next.completeBy;
    delete next.completeDTG;
    return next;
}

export function withNotes(task: ChecklistTask, notes: string): ChecklistTask {
    const next: ChecklistTask = { ...task };
    if (notes.trim() === '') delete next.notes;
    else next.notes = notes;
    return next;
}

export function withValues(task: ChecklistTask, values: string[]): ChecklistTask {
    return { ...task, values: [...values] };
}

/** What identifies a version of a task, to tell whether someone else changed it meanwhile */
export function taskSignature(task: ChecklistTask): string {
    return JSON.stringify([
        task.status ?? '',
        task.customStatus ?? '',
        task.completeBy ?? '',
        task.completeDTG ?? '',
        task.notes ?? '',
        task.values,
    ]);
}

/**
 * A template from a checklist that is running: the same columns and tasks, without who did what and when.
 * Due times relative to the start stay, absolute ones are dropped
 */
export function toTemplate(checklist: Checklist, name: string, description: string): Checklist {
    return {
        details: {
            uid: '',
            name,
            description,
            startTime: '',
            templateName: name,
            creatorUid: '',
            creatorCallsign: '',
            missions: [],
        },
        columns: checklist.columns.map(column => ({ ...column, items: [...column.items] })),
        tasks: checklist.tasks.map((task) => {
            const out: ChecklistTask = {
                uid: '',
                number: task.number,
                lineBreak: task.lineBreak,
                bgColor: task.bgColor,
                values: [...task.values],
            };
            if (task.lineBreakText !== undefined) out.lineBreakText = task.lineBreakText;
            if (task.dueRelativeTime !== undefined) out.dueRelativeTime = task.dueRelativeTime;
            return out;
        }),
    };
}

/** HH:MM in the user's time zone, an empty string for a time that cannot be read */
export function clock(iso: string | undefined): string {
    if (!iso) return '';
    const at = new Date(iso);
    if (Number.isNaN(at.getTime())) return '';
    return at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

/** A date and time for a list, in the user's time zone. An empty string for a time that cannot be read */
export function when(iso: string | undefined): string {
    if (!iso) return '';
    const at = new Date(iso);
    if (Number.isNaN(at.getTime())) return '';
    return at.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
