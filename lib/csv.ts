import { headingText, isHeading } from './model.ts';
import type { Checklist } from './types.ts';

/** RFC 4180 quoting for a spreadsheet: quote a cell that holds a comma, a quote or a line break */
export function cell(value: string): string {
    return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

/** A spreadsheet runs a cell that starts with one of these as a formula */
function inert(value: string): string {
    return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function row(cells: string[]): string {
    return cells.map(cell).join(',');
}

/**
 * The checklist as a template CSV, in the format TAK Server reads: a row of column names, a row of column
 * formats, then one row per task. Uploading it again makes a template with the same columns and tasks.
 * The choices of a List column are not part of the format and are not written
 */
export function templateCSV(checklist: Checklist): string {
    const lines: string[] = [];
    lines.push(row(['', ...checklist.columns.map(column => column.name)]));
    // A key with no value ("bgcolor=") is left out: the TAK Server reads the value of each key it finds and fails on a missing one
    lines.push(row(['', ...checklist.columns.map((column) => {
        const parts = [`type=${column.type}`, `width=${column.width}`];
        if (column.bgColor) parts.push(`bgcolor=${column.bgColor}`);
        if (column.textColor) parts.push(`textcolor=${column.textColor}`);
        parts.push(`editable=${column.editable}`);
        return parts.join('|');
    })]));

    for (const task of [...checklist.tasks].sort((a, b) => a.number - b.number)) {
        const format: string[] = [];
        if (isHeading(task)) format.push('break=true');
        if (task.bgColor) format.push(`bgcolor=${task.bgColor}`);
        lines.push(row([format.join('|'), ...checklist.columns.map((_, i) => task.values[i] ?? '')]));
    }

    return lines.join('\r\n') + '\r\n';
}

/**
 * A record of a checklist for a spreadsheet: every column, then who completed each task and when, its due time and its
 * notes. Heading rows are kept. Text that a spreadsheet would run as a formula is made harmless. It is not a template
 */
export function reportCSV(checklist: Checklist): string {
    const lines: string[] = [];
    lines.push(row([...checklist.columns.map(column => column.name), 'Status', 'Completed by', 'Completed at', 'Due', 'Notes']));

    for (const task of [...checklist.tasks].sort((a, b) => a.number - b.number)) {
        if (isHeading(task)) {
            lines.push(row([inert(headingText(task)), ...checklist.columns.slice(1).map(() => ''), '', '', '', '', '']));
            continue;
        }

        lines.push(row([
            ...checklist.columns.map((_, i) => inert(task.values[i] ?? '')),
            task.status ?? '',
            inert(task.completeBy ?? ''),
            task.completeDTG ?? '',
            task.dueDTG ?? task.dueRelativeTime ?? '',
            inert(task.notes ?? ''),
        ]));
    }

    return lines.join('\r\n') + '\r\n';
}

/** A name that is safe to save a file as */
export function fileName(name: string, extension: string): string {
    const base = name.replace(/[^A-Za-z0-9._ -]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80) || 'checklist';
    return `${base}.${extension}`;
}
