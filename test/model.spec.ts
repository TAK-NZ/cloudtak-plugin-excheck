import { afterEach, describe, expect, it } from 'vitest';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { useHostTime } from '../lib/hostTime.ts';
import {
    clock, completeTask, dueAt, dueContext, dueLabel, filterCounts, headingText, isDone, isOverdue, parseOffset, progressOf, reopenTask, sections, span,
    taskDetails, taskSignature, taskTitle, when, withNotes, withValues,
} from '../lib/model.ts';
import { checklist, task } from './fixtures.ts';

const NOON = Date.parse('2026-12-12T11:00:00.000Z');
const TEN_THIRTY = Date.parse('2026-12-12T10:30:00.000Z');

describe('progress', () => {
    it('counts tasks, done and overdue without the heading rows', () => {
        expect(progressOf(checklist(), TEN_THIRTY)).toEqual({ total: 5, done: 2, overdue: 2 });
    });

    it('counts a task as overdue when its due time has passed, not before', () => {
        expect(progressOf(checklist(), Date.parse('2026-12-12T10:00:00.000Z')).overdue).toBe(1);
        expect(progressOf(checklist(), NOON).overdue).toBe(2);
        expect(progressOf(checklist(), Date.parse('2026-12-12T11:41:00.000Z')).overdue).toBe(3);
    });

    it('never counts a done task or a heading as overdue', () => {
        expect(isOverdue(task({ uid: 'x', number: 0, status: 'Complete', dueDTG: '2020-01-01T00:00:00.000Z' }), NOON)).toBe(false);
        expect(isOverdue(task({ uid: 'x', number: 0, lineBreak: true, dueDTG: '2020-01-01T00:00:00.000Z' }), NOON)).toBe(false);
    });

    it('ignores a due time it cannot read', () => {
        expect(isOverdue(task({ uid: 'x', number: 0, dueDTG: 'tomorrow' }), NOON)).toBe(false);
    });
});

describe('filters and sections', () => {
    it('counts each filter', () => {
        expect(filterCounts(checklist(), TEN_THIRTY)).toEqual({ all: 5, open: 3, overdue: 2, done: 2 });
    });

    it('groups the tasks under the heading rows, in order', () => {
        const out = sections(checklist());
        expect(out.map(s => s.heading)).toEqual(['Phase 1', 'Phase 2']);
        expect(out[0].tasks.map(t => t.uid)).toEqual(['t1', 't2']);
        expect(out[1].tasks.map(t => t.uid)).toEqual(['t3', 't4', 't5']);
    });

    it('puts tasks before the first heading in a section of their own', () => {
        const list = checklist();
        list.tasks.unshift(task({ uid: 't0', number: -1, values: ['First'] }));
        const out = sections(list);
        expect(out[0].heading).toBeUndefined();
        expect(out[0].tasks.map(t => t.uid)).toEqual(['t0']);
    });

    it('sorts by task number whatever the order they came in', () => {
        const list = checklist();
        list.tasks.reverse();
        expect(sections(list).flatMap(s => s.tasks.map(t => t.uid))).toEqual(['t1', 't2', 't3', 't4', 't5']);
    });

    it('drops the sections with nothing in them when a filter is on, and keeps them when it is not', () => {
        expect(sections(checklist(), 'done', TEN_THIRTY).map(s => s.heading)).toEqual(['Phase 1']);
        expect(sections(checklist(), 'overdue', TEN_THIRTY).map(s => s.heading)).toEqual(['Phase 2']);

        const list = checklist();
        list.tasks = list.tasks.filter(t => t.uid !== 't3' && t.uid !== 't4' && t.uid !== 't5');
        expect(sections(list).map(s => s.heading)).toEqual(['Phase 1', 'Phase 2']);
    });

    it('reads the text of a heading from its own field or its first value', () => {
        expect(headingText(task({ uid: 'h', number: 0, lineBreak: true, lineBreakText: ' Phase 1 ', values: ['x'] }))).toBe('Phase 1');
        expect(headingText(task({ uid: 'h', number: 0, lineBreak: true, values: ['', 'Phase 2'] }))).toBe('Phase 2');
    });
});

describe('task text', () => {
    it('uses the first column as the title and lists the other values that are not blank', () => {
        const t = task({ uid: 'x', number: 0, values: ['Close the road', 'Police', ''] });
        expect(taskTitle(t)).toBe('Close the road');
        expect(taskDetails(t, checklist().columns)).toEqual([{ name: 'Owner', value: 'Police' }]);
    });

    it('has a title for a task with no text and names a column that has no name', () => {
        expect(taskTitle(task({ uid: 'x', number: 0, values: [] }))).toBe('(no text)');
        expect(taskDetails(task({ uid: 'x', number: 0, values: ['a', 'b'] }), [])).toEqual([{ name: 'Column 2', value: 'b' }]);
    });
});

describe('changing a task', () => {
    const now = new Date('2026-12-12T10:30:00.000Z');

    it('completes a task with the callsign and the time', () => {
        const next = completeTask(task({ uid: 'x', number: 0 }), 'SAM', now);
        expect(next).toMatchObject({ status: 'Complete', completeBy: 'SAM', completeDTG: '2026-12-12T10:30:00.000Z' });
    });

    it('completes a task that is late or past its due time as Complete (late)', () => {
        expect(completeTask(task({ uid: 'x', number: 0, status: 'Late' }), 'SAM', now).status).toBe('Complete (late)');
        expect(completeTask(task({ uid: 'x', number: 0, dueDTG: '2026-12-12T10:00:00.000Z' }), 'SAM', now).status).toBe('Complete (late)');
        expect(completeTask(task({ uid: 'x', number: 0, dueDTG: '2026-12-12T11:00:00.000Z' }), 'SAM', now).status).toBe('Complete');
    });

    it('reopens a task to Pending without who completed it and when', () => {
        const done = task({ uid: 'x', number: 0, status: 'Complete', completeBy: 'SAM', completeDTG: '2026-12-12T09:52:00.000Z', notes: 'kept' });
        const next = reopenTask(done);
        expect(next.status).toBe('Pending');
        expect('completeBy' in next).toBe(false);
        expect('completeDTG' in next).toBe(false);
        expect(next.notes).toBe('kept');
        expect(isDone(next)).toBe(false);
    });

    it('does not change the task it was given', () => {
        const original = task({ uid: 'x', number: 0, status: 'Complete', completeBy: 'SAM' });
        const copy = JSON.stringify(original);
        reopenTask(original);
        completeTask(original, 'ALEX', now);
        withNotes(original, 'n');
        withValues(original, ['z']);
        expect(JSON.stringify(original)).toBe(copy);
    });

    it('sets and clears notes, and sets values', () => {
        const t = task({ uid: 'x', number: 0 });
        expect(withNotes(t, 'Cones placed').notes).toBe('Cones placed');
        expect('notes' in withNotes(withNotes(t, 'x'), '  ')).toBe(false);
        expect(withValues(t, ['New', 'NZTA']).values).toEqual(['New', 'NZTA']);
    });

    it('tells two versions of a task apart by what a user can change', () => {
        const t = task({ uid: 'x', number: 0 });
        expect(taskSignature(t)).toBe(taskSignature({ ...t }));
        expect(taskSignature(t)).not.toBe(taskSignature(completeTask(t, 'SAM', now)));
        expect(taskSignature(t)).not.toBe(taskSignature(withNotes(t, 'n')));
        expect(taskSignature(t)).not.toBe(taskSignature(withValues(t, ['other'])));
    });
});

describe('clock', () => {
    it('gives nothing for a time that cannot be read', () => {
        expect(clock(undefined)).toBe('');
        expect(clock('soon')).toBe('');
        expect(clock('2026-12-12T09:52:00.000Z')).toMatch(/\d/);
    });
});

describe('the times of the app', () => {
    afterEach(() => useHostTime({} as PluginAPI));
    const formatter = (input: string | number | Date, format = 'full') => `${format}:${new Date(input).toISOString()}`;
    it('are used for a time of day and for a date and time, when the app has a formatter', () => {
        useHostTime({ time: { format: formatter } } as unknown as PluginAPI);
        expect(clock('2026-12-12T09:52:00.000Z')).toBe('time:2026-12-12T09:52:00.000Z');
        expect(when('2026-12-12T09:52:00.000Z')).toBe('short:2026-12-12T09:52:00.000Z');
    });
    it('still give nothing for a time that cannot be read', () => {
        useHostTime({ time: { format: formatter } } as unknown as PluginAPI);
        expect(clock('soon')).toBe('');
        expect(when(undefined)).toBe('');
    });
    it('are the device\'s own when the app has no formatter, as in an older CloudTAK', () => {
        useHostTime({} as PluginAPI);
        expect(when('2026-12-12T09:52:00.000Z')).toMatch(/\d/);
        expect(clock('2026-12-12T09:52:00.000Z')).toMatch(/\d/);
    });
});
describe('a time after the start', () => {
    it('reads hours and minutes, with or without T+ and seconds, and minutes or hours with a unit', () => {
        const minutes = (n: number) => n * 60000;
        expect(parseOffset('00:30')).toBe(minutes(30));
        expect(parseOffset('T+00:15')).toBe(minutes(15));
        expect(parseOffset('+1:05')).toBe(minutes(65));
        expect(parseOffset(' 01:30:15 ')).toBe(minutes(90) + 15000);
        expect(parseOffset('30m')).toBe(minutes(30));
        expect(parseOffset('2h')).toBe(minutes(120));
        expect(parseOffset('1h30m')).toBe(minutes(90));
        expect(parseOffset('1 h 30 min')).toBe(minutes(90));
    });
    it('reads nothing else, and nothing before the start', () => {
        for (const value of ['', ' ', 'soon', 'T-00:30', '-00:30', '00:75', '10:00 AM', 'm', 'h', undefined]) {
            expect(parseOffset(value as string)).toBeUndefined();
        }
    });
    it('is the due time of a task, from the start of the checklist', () => {
        const list = checklist();
        const context = dueContext(list);
        const start = Date.parse(list.details.startTime);
        expect(dueAt(task({ uid: 'x', number: 0, values: ['A', 'IC', 'T+00:45'] }), context)).toBe(start + 45 * 60000);
        // An absolute due time wins, and nothing is worked out without the checklist
        expect(dueAt(task({ uid: 'x', number: 0, values: ['A', 'IC', 'T+00:45'], dueDTG: '2026-12-12T12:00:00.000Z' }), context)).toBe(Date.parse('2026-12-12T12:00:00.000Z'));
        expect(dueAt(task({ uid: 'x', number: 0, values: ['A', 'IC', 'T+00:45'] }))).toBeUndefined();
        expect(dueAt(task({ uid: 'x', number: 0, values: ['A', 'IC', 'later'] }), context)).toBeUndefined();
        expect(dueAt(task({ uid: 'x', number: 0, values: ['A', 'IC', 'T+00:45'] }), { ...context, startTime: '' })).toBeUndefined();
    });
    it('makes a task overdue once its time after the start has passed', () => {
        const list = checklist();
        list.tasks = [task({ uid: 'x', number: 0, values: ['A', 'IC', '00:30'] })];
        expect(progressOf(list, Date.parse('2026-12-12T10:09:00.000Z')).overdue).toBe(0);
        expect(progressOf(list, Date.parse('2026-12-12T10:11:00.000Z')).overdue).toBe(1);
        expect(filterCounts(list, Date.parse('2026-12-12T10:11:00.000Z')).overdue).toBe(1);
        const done = completeTask(list.tasks[0], 'SAM', new Date('2026-12-12T10:11:00.000Z'), dueContext(list));
        expect(done.status).toBe('Complete (late)');
    });
    it('is not shown as a value of the task when it is shown as when the task is due', () => {
        const list = checklist();
        expect(taskDetails(list.tasks[1], list.columns)).toEqual([{ name: 'Owner', value: 'Police' }]);
        expect(taskDetails(task({ uid: 'x', number: 0, values: ['A', 'IC', 'later'] }), list.columns)).toEqual([
            { name: 'Owner', value: 'IC' }, { name: 'Due', value: 'later' },
        ]);
    });
    it('says how long until a task is due, or how long ago it was', () => {
        const at = Date.parse('2026-12-12T10:40:00.000Z');
        expect(dueLabel(at, at - 12 * 60000, false)).toMatch(/^due .+, in 12 min$/);
        expect(dueLabel(at, at + 3 * 60000, false)).toMatch(/^due .+, 3 min ago$/);
        expect(dueLabel(at, at - 12 * 60000, true)).toMatch(/^due [^,]+$/);
        expect(span(20000)).toBe('less than a minute');
        expect(span(65 * 60000)).toBe('1 h 05 min');
        expect(span(50 * 3600000)).toBe('2 days');
    });
});
