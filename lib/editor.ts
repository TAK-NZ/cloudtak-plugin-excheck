import { parseOffset } from './model.ts';
import type { Checklist, ChecklistColumn, ChecklistTask, ColumnType } from './types.ts';

/**
 * A template being edited: plain data with no server details, and operations that return a new draft so the page can
 * simply replace what it holds. Rows are tasks and phase headings in the order of the checklist.
 */

export const MAX_COLUMNS = 50;
export const MAX_TASKS = 2000;
export const MAX_VALUE = 5000;

/**
 * What a name, description or channel of a template in chosen channels can hold: the TAK Server's file upload takes letters,
 * digits, spaces and . ( ) ! = @ # $ & ^ * _ - + [ ] { } : , / | \\ and refuses the rest, an apostrophe or a semicolon for one
 */
export const UPLOAD_SAFE = /^[\p{L}\p{N}\w\s.()!=@#$&^*_\-+[\]{}:,./|\\]*$/u;

export const COLUMN_TYPES: Array<{ value: ColumnType; label: string }> = [
    { value: 'ShortString', label: 'Text' },
    { value: 'LongString', label: 'Long text' },
    { value: 'Integer', label: 'Number' },
    { value: 'ActualTime', label: 'Date and time' },
    { value: 'RelativeTime', label: 'Time after the start' },
    { value: 'List', label: 'Choice from a list' },
];

export interface DraftColumn {
    key: string;
    name: string;
    type: ColumnType;
    width: number;
    bgColor: string;
    textColor: string;
    /** Users can change the value while the checklist is running */
    editable: boolean;
    /** The choices of a List column */
    items: string[];
}

export interface DraftRow {
    key: string;
    /** A phase heading: its text is the first value */
    heading: boolean;
    values: string[];
    bgColor: string;
    /** Kept as the template had it, the editor does not change it */
    dueRelativeTime?: string;
}

export interface Draft {
    name: string;
    description: string;
    columns: DraftColumn[];
    rows: DraftRow[];
}

function key(): string {
    return crypto.randomUUID();
}

function column(name: string, type: ColumnType, width: number, editable: boolean): DraftColumn {
    return { key: key(), name, type, width, bgColor: '', textColor: '', editable, items: [] };
}

function row(heading: boolean, columns: number): DraftRow {
    return { key: key(), heading, values: Array.from({ length: columns }, () => ''), bgColor: '' };
}

/** A new template: the usual three columns, a phase and an empty task */
export function blankDraft(): Draft {
    const columns = [column('Task', 'ShortString', 300, false), column('Owner', 'ShortString', 120, true), column('Due', 'RelativeTime', 80, false)];
    const heading = row(true, columns.length);
    heading.values[0] = 'Phase 1';
    return { name: '', description: '', columns, rows: [heading, row(false, columns.length)] };
}

export function draftFromTemplate(template: Checklist): Draft {
    const columns = template.columns.map(c => ({ ...c, key: key(), items: [...c.items] }));
    const rows = [...template.tasks].sort((a, b) => a.number - b.number).map((task) => {
        const out: DraftRow = {
            key: key(),
            heading: task.lineBreak,
            values: columns.map((_, i) => task.values[i] ?? ''),
            bgColor: task.bgColor,
        };
        if (task.lineBreak && !out.values[0]) out.values[0] = task.lineBreakText ?? '';
        if (task.dueRelativeTime !== undefined) out.dueRelativeTime = task.dueRelativeTime;
        return out;
    });
    return { name: template.details.name, description: template.details.description, columns, rows };
}

/** The template as the relay takes it: no UIDs, which the TAK Server gives, and tasks numbered in order */
export function templateFromDraft(draft: Draft): Checklist {
    const name = draft.name.trim();
    const columns: ChecklistColumn[] = draft.columns.map(c => ({
        name: c.name.trim(),
        type: c.type,
        width: c.width,
        bgColor: c.bgColor,
        textColor: c.textColor,
        editable: c.editable,
        items: c.type === 'List' ? c.items.map(i => i.trim()).filter(Boolean) : [],
    }));

    const tasks: ChecklistTask[] = draft.rows.map((r, number) => {
        const values = columns.map((_, i) => (r.values[i] ?? '').trim());
        const task: ChecklistTask = { uid: '', number, lineBreak: r.heading, bgColor: r.bgColor, values };
        if (r.heading) {
            task.values = columns.map((_, i) => i === 0 ? values[0] : '');
            task.lineBreakText = values[0];
        }
        if (r.dueRelativeTime !== undefined) task.dueRelativeTime = r.dueRelativeTime;
        return task;
    });

    return {
        details: {
            uid: '',
            name,
            description: draft.description.trim(),
            startTime: '',
            templateName: name,
            creatorUid: '',
            creatorCallsign: '',
            missions: [],
        },
        columns,
        tasks,
    };
}

/** What stops a draft from being saved, in the words for the user. Empty when it can be saved */
export function problems(draft: Draft, channels?: string[]): string[] {
    const out: string[] = [];

    if (!draft.name.trim()) out.push('The template needs a name.');
    if (channels !== undefined) {
        if (!channels.length) out.push('Choose at least one channel that can see the template.');
        if (!UPLOAD_SAFE.test(draft.name)) out.push('The name has a character that a template in chosen channels cannot have, such as an apostrophe or a semicolon.');
        if (!UPLOAD_SAFE.test(draft.description)) out.push('The description has a character that a template in chosen channels cannot have, such as an apostrophe or a semicolon.');
    }
    if (draft.columns.length === 0) out.push('The template needs at least one column.');
    if (draft.columns.length > MAX_COLUMNS) out.push(`A template has at most ${MAX_COLUMNS} columns.`);

    const seen = new Set<string>();
    draft.columns.forEach((c, i) => {
        const name = c.name.trim();
        if (!name) out.push(`Column ${i + 1} needs a name.`);
        else if (seen.has(name.toLowerCase())) out.push(`There are two columns called ${name}.`);
        seen.add(name.toLowerCase());
        if (c.type === 'List' && c.items.map(item => item.trim()).filter(Boolean).length === 0) out.push(`The list column ${name || i + 1} needs at least one choice.`);
    });

    const tasks = draft.rows.filter(r => !r.heading);
    if (tasks.length === 0) out.push('The template needs at least one task.');
    if (draft.rows.length > MAX_TASKS) out.push(`A template has at most ${MAX_TASKS} tasks and phases.`);

    draft.rows.forEach((r, i) => {
        if (!(r.values[0] ?? '').trim()) out.push(r.heading ? `Phase ${i + 1} of the list needs a name.` : `Row ${i + 1} needs text in ${draft.columns[0]?.name || 'the first column'}.`);
        if (r.values.some(v => v.length > MAX_VALUE)) out.push(`Row ${i + 1} has a value that is too long.`);
        if (!r.heading) {
            draft.columns.forEach((c, ci) => {
                const value = (r.values[ci] ?? '').trim();
                if (c.type === 'RelativeTime' && value && parseOffset(value) === undefined) {
                    out.push(`Row ${i + 1}: ${c.name.trim() || `column ${ci + 1}`} is a time after the start, written like 00:30 or 1h30m.`);
                }
            });
        }
    });

    return out;
}

/** The list with the item at `index` one place earlier (-1) or later (1). The same list when it cannot move */
export function moveItem<T>(list: T[], index: number, delta: -1 | 1): T[] {
    const to = index + delta;
    if (index < 0 || index >= list.length || to < 0 || to >= list.length) return list;
    const next = [...list];
    [next[index], next[to]] = [next[to], next[index]];
    return next;
}

export function addColumn(draft: Draft): Draft {
    if (draft.columns.length >= MAX_COLUMNS) return draft;
    let n = draft.columns.length + 1;
    const taken = new Set(draft.columns.map(c => c.name.toLowerCase()));
    while (taken.has(`column ${n}`)) n++;
    return {
        ...draft,
        columns: [...draft.columns, column(`Column ${n}`, 'ShortString', 120, true)],
        rows: draft.rows.map(r => ({ ...r, values: [...r.values, ''] })),
    };
}

/** The first column holds the text of a task, so it cannot be removed */
export function removeColumn(draft: Draft, index: number): Draft {
    if (index <= 0 || index >= draft.columns.length) return draft;
    return {
        ...draft,
        columns: draft.columns.filter((_, i) => i !== index),
        rows: draft.rows.map(r => ({ ...r, values: r.values.filter((_, i) => i !== index) })),
    };
}

/** Move a column, and the values of every row with it. The first column does not move, nor does another take its place */
export function moveColumn(draft: Draft, index: number, delta: -1 | 1): Draft {
    const to = index + delta;
    if (index <= 0 || to <= 0 || to >= draft.columns.length) return draft;
    return {
        ...draft,
        columns: moveItem(draft.columns, index, delta),
        rows: draft.rows.map(r => ({ ...r, values: moveItem(r.values, index, delta) })),
    };
}

/** A new task or phase after the row at `after`, at the end when there is none */
export function addRow(draft: Draft, heading: boolean, after?: number): Draft {
    if (draft.rows.length >= MAX_TASKS) return draft;
    const at = after === undefined || after < 0 || after >= draft.rows.length ? draft.rows.length : after + 1;
    const rows = [...draft.rows];
    rows.splice(at, 0, row(heading, draft.columns.length));
    return { ...draft, rows };
}

export function removeRow(draft: Draft, index: number): Draft {
    return { ...draft, rows: draft.rows.filter((_, i) => i !== index) };
}

export function moveRow(draft: Draft, index: number, delta: -1 | 1): Draft {
    return { ...draft, rows: moveItem(draft.rows, index, delta) };
}

/** An example value of a column from the rows that have one, to show how it is written */
export function exampleOf(draft: Draft, column: number): string {
    for (const r of draft.rows) {
        if (r.heading) continue;
        const value = (r.values[column] ?? '').trim();
        if (value) return value;
    }
    return '';
}
/** A copy of the row at `index`, right below it */
export function duplicateRow(draft: Draft, index: number): Draft {
    const source = draft.rows[index];
    if (!source || draft.rows.length >= MAX_TASKS) return draft;
    const rows = [...draft.rows];
    rows.splice(index + 1, 0, { ...source, key: key(), values: [...source.values] });
    return { ...draft, rows };
}
/**
 * The cells of text that a spreadsheet puts on the clipboard: rows end with a line break, cells with a tab, and a cell that holds a
 * line break, a tab or a quote is in quotes with a quote written twice. A line break at the very end does not make another row
 */
export function parseGrid(text: string): string[][] {
    const rows: string[][] = [];
    let cell = '';
    let current: string[] = [];
    let quoted = false;
    const input = text.replace(/\r\n?/g, '\n');
    for (let i = 0; i < input.length; i++) {
        const c = input[i];
        if (quoted) {
            if (c === '"' && input[i + 1] === '"') {
                cell += '"';
                i++;
            } else if (c === '"') {
                quoted = false;
            } else {
                cell += c;
            }
        } else if (c === '"' && cell === '') {
            quoted = true;
        } else if (c === '\t') {
            current.push(cell);
            cell = '';
        } else if (c === '\n') {
            current.push(cell);
            rows.push(current);
            current = [];
            cell = '';
        } else {
            cell += c;
        }
    }
    if (cell !== '' || current.length) {
        current.push(cell);
        rows.push(current);
    }
    return rows;
}
/**
 * Put cells copied from a spreadsheet into the tasks, the first cell where the user pasted. A row that is past the last one is added
 * as a task, a cell past the last column is dropped, and a phase takes only its text (its first cell, when the paste starts there)
 */
export function pasteBlock(draft: Draft, startRow: number, startColumn: number, grid: string[][]): Draft {
    if (!grid.length || startRow < 0 || startColumn < 0 || startColumn >= draft.columns.length) return draft;
    let next = draft;
    grid.forEach((cells, r) => {
        const at = startRow + r;
        while (at >= next.rows.length && next.rows.length < MAX_TASKS) next = addRow(next, false);
        if (at >= next.rows.length) return;
        const rows = [...next.rows];
        const target = rows[at];
        const values = [...target.values];
        cells.forEach((cell, c) => {
            const column = startColumn + c;
            if (column >= next.columns.length) return;
            if (target.heading && column > 0) return;
            values[column] = cell.slice(0, MAX_VALUE);
        });
        rows[at] = { ...target, values };
        next = { ...next, rows };
    });
    return next;
}
