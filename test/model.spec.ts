import { describe, expect, it } from 'vitest';
import {
    clock, completeTask, filterCounts, headingText, isDone, isOverdue, newTask, progressOf, reopenTask, sections,
    taskDetails, taskSignature, taskTitle, toTemplate, withNotes, withValues,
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

describe('new tasks and templates', () => {
    it('adds a task at the end with a value for each column', () => {
        const list = checklist();
        const added = newTask(list, ['Check the radios'], 'new-uid');
        expect(added).toMatchObject({ uid: 'new-uid', number: 7, lineBreak: false, status: 'Pending' });
        expect(added.values).toEqual(['Check the radios', '', '']);
    });

    it('makes a template without who did what, notes or absolute due times', () => {
        const list = checklist();
        list.tasks[1].notes = 'a note';
        list.tasks[1].dueRelativeTime = 'T+00:15';
        const template = toTemplate(list, 'Cordon', 'A cordon');

        expect(template.details).toMatchObject({ uid: '', name: 'Cordon', description: 'A cordon', startTime: '', missions: [] });
        expect(template.columns).toEqual(list.columns);
        expect(template.columns[1].items).not.toBe(list.columns[1].items);
        expect(template.tasks).toHaveLength(list.tasks.length);
        for (const t of template.tasks) {
            expect(t.uid).toBe('');
            for (const key of ['status', 'completeBy', 'completeDTG', 'notes', 'dueDTG', 'customStatus']) {
                expect(key in t).toBe(false);
            }
        }
        expect(template.tasks[1].dueRelativeTime).toBe('T+00:15');
        expect(template.tasks[0]).toMatchObject({ lineBreak: true, lineBreakText: 'Phase 1' });
    });
});

describe('clock', () => {
    it('gives nothing for a time that cannot be read', () => {
        expect(clock(undefined)).toBe('');
        expect(clock('soon')).toBe('');
        expect(clock('2026-12-12T09:52:00.000Z')).toMatch(/\d/);
    });
});
