import type { Checklist, ChecklistColumn, ChecklistProgress, ChecklistTask } from './types.ts';

/** Pure functions over the checklist model: what is done, what is late, and the changes a user makes to a task */

export type Filter = 'all' | 'open' | 'overdue' | 'done';

export function isHeading(task: ChecklistTask): boolean {
    return task.lineBreak;
}

export function isDone(task: ChecklistTask): boolean {
    return task.status === 'Complete' || task.status === 'Complete (late)';
}

/** The absolute due time of a task in milliseconds, undefined when it has none */
export function dueAt(task: ChecklistTask): number | undefined {
    if (!task.dueDTG) return undefined;
    const due = Date.parse(task.dueDTG);
    return Number.isNaN(due) ? undefined : due;
}

/**
 * A task that is not done and is either marked `Late` or past its due time. `dueRelativeTime` is not used: how
 * the ExCheck clients write it relative to the start of the checklist has not been confirmed
 */
export function isOverdue(task: ChecklistTask, now: number = Date.now()): boolean {
    if (isHeading(task) || isDone(task)) return false;
    if (task.status === 'Late') return true;
    const due = dueAt(task);
    return due !== undefined && due < now;
}

export function progressOf(checklist: Checklist, now: number = Date.now()): Pick<ChecklistProgress, 'total' | 'done' | 'overdue'> {
    let total = 0;
    let done = 0;
    let overdue = 0;

    for (const task of checklist.tasks) {
        if (isHeading(task)) continue;
        total++;
        if (isDone(task)) done++;
        else if (isOverdue(task, now)) overdue++;
    }

    return { total, done, overdue };
}

export function matches(task: ChecklistTask, filter: Filter, now: number = Date.now()): boolean {
    if (filter === 'all') return true;
    if (filter === 'done') return isDone(task);
    if (filter === 'overdue') return isOverdue(task, now);
    return !isDone(task);
}

export function filterCounts(checklist: Checklist, now: number = Date.now()): Record<Filter, number> {
    const tasks = checklist.tasks.filter(task => !isHeading(task));
    return {
        all: tasks.length,
        open: tasks.filter(task => matches(task, 'open', now)).length,
        overdue: tasks.filter(task => matches(task, 'overdue', now)).length,
        done: tasks.filter(task => matches(task, 'done', now)).length,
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
    const out: Section[] = [];
    let current: Section | undefined;

    for (const task of ordered) {
        if (isHeading(task)) {
            current = { key: task.uid || `heading-${out.length}`, heading: headingText(task), tasks: [] };
            out.push(current);
            continue;
        }

        if (!matches(task, filter, now)) continue;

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
        out.push({ name: columns[i]?.name || `Column ${i + 1}`, value: task.values[i] });
    }
    return out;
}

/** The task as the user completed it, now. A task that is late or past its due time is `Complete (late)` */
export function completeTask(task: ChecklistTask, callsign: string, now: Date = new Date()): ChecklistTask {
    const late = isOverdue(task, now.getTime());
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

/** A new task at the end of the checklist, with a value for each column */
export function newTask(checklist: Checklist, values: string[], uid: string = crypto.randomUUID()): ChecklistTask {
    const number = checklist.tasks.reduce((max, task) => Math.max(max, task.number), -1) + 1;
    return {
        uid,
        number,
        lineBreak: false,
        bgColor: '',
        values: checklist.columns.map((_, i) => values[i] ?? ''),
        status: 'Pending',
    };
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
