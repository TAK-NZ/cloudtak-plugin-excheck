import { describe, expect, it } from 'vitest';
import {
    MAX_COLUMNS,
    UPLOAD_SAFE,
    addColumn,
    addRow,
    blankDraft,
    draftFromTemplate,
    exampleOf,
    moveColumn,
    moveItem,
    moveRow,
    problems,
    removeColumn,
    removeRow,
    templateFromDraft,
    duplicateRow,
    parseGrid,
    pasteBlock,
    MAX_TASKS,
} from '../lib/editor.ts';
import type { Draft } from '../lib/editor.ts';
import { checklist } from './fixtures.ts';

/** A draft that can be saved: two columns, a phase and two tasks */
function ready(): Draft {
    const draft = blankDraft();
    draft.name = 'Cordon';
    draft.rows[1].values = ['Close the bridge', 'Police', '00:15'];
    return draft;
}

describe('blankDraft', () => {
    it('has the usual columns, a phase and an empty task', () => {
        const draft = blankDraft();
        expect(draft.columns.map(c => [c.name, c.type, c.editable])).toEqual([['Task', 'ShortString', false], ['Owner', 'ShortString', true], ['Due', 'RelativeTime', false]]);
        expect(draft.rows.map(r => r.heading)).toEqual([true, false]);
        expect(draft.rows[0].values).toEqual(['Phase 1', '', '']);
        expect(draft.rows[1].values).toEqual(['', '', '']);
    });

    it('is not ready to save until it has a name and a task', () => {
        expect(problems(blankDraft())).toEqual(['The template needs a name.', 'Row 2 needs text in Task.']);
        expect(problems(ready())).toEqual([]);
    });
});

describe('a template and its draft', () => {
    it('keeps the columns, the order, the headings and the due times when a template is opened and saved again', () => {
        const source = checklist();
        source.tasks[2].dueRelativeTime = 'T+00:30';
        source.tasks.reverse();

        const saved = templateFromDraft(draftFromTemplate(source));

        expect(saved.columns).toEqual(source.columns);
        expect(saved.tasks.map(t => t.values[0])).toEqual(['Phase 1', 'Close the bridge', 'Door-knock zone A', 'Phase 2', 'Register residents', 'Open the welfare centre', 'Hand over']);
        expect(saved.tasks.map(t => t.number)).toEqual([0, 1, 2, 3, 4, 5, 6]);
        expect(saved.tasks.map(t => t.lineBreak)).toEqual([true, false, false, true, false, false, false]);
        expect(saved.tasks[2].dueRelativeTime).toBe('T+00:30');
        expect(saved.details).toMatchObject({ uid: '', name: 'Waimakariri cordon', templateName: 'Waimakariri cordon', startTime: '', missions: [] });
    });

    it('writes no status, notes or who completed a task', () => {
        for (const task of templateFromDraft(draftFromTemplate(checklist())).tasks) {
            for (const key of ['status', 'completeBy', 'completeDTG', 'notes', 'dueDTG', 'customStatus']) expect(key in task).toBe(false);
            expect(task.uid).toBe('');
        }
    });

    it('writes a phase as its text in the first column and blanks after it', () => {
        const phase = templateFromDraft(draftFromTemplate(checklist())).tasks[0];
        expect(phase).toMatchObject({ lineBreak: true, lineBreakText: 'Phase 1', values: ['Phase 1', '', ''] });
    });

    it('takes the text of a phase from its own field when the values are blank', () => {
        const source = checklist();
        source.tasks[0].values = ['', '', ''];
        expect(draftFromTemplate(source).rows[0].values[0]).toBe('Phase 1');
    });

    it('trims what was typed, and drops blank choices and the choices of a column that is not a list', () => {
        const draft = ready();
        draft.name = '  Cordon  ';
        draft.description = ' A cordon ';
        draft.rows[1].values = ['  Close the bridge ', ' Police', ''];
        draft.columns[1].type = 'List';
        draft.columns[1].items = [' Police ', '', 'NZTA'];
        draft.columns[2].items = ['left over'];

        const saved = templateFromDraft(draft);

        expect(saved.details).toMatchObject({ name: 'Cordon', description: 'A cordon' });
        expect(saved.tasks[1].values).toEqual(['Close the bridge', 'Police', '']);
        expect(saved.columns[1].items).toEqual(['Police', 'NZTA']);
        expect(saved.columns[2].items).toEqual([]);
    });

    it('does not share a list with the template it was made from', () => {
        const source = checklist();
        const draft = draftFromTemplate(source);
        draft.columns[1].items.push('new');
        expect(source.columns[1].items).toEqual(['Police', 'NZTA', 'IC']);
    });
});

describe('problems', () => {
    it('names each one', () => {
        const draft = ready();
        draft.name = ' ';
        draft.columns[1].name = '';
        draft.columns[2].name = 'task';
        draft.columns[2].type = 'List';
        draft.rows[0].values[0] = '';
        draft.rows[1].values[0] = '';

        expect(problems(draft)).toEqual([
            'The template needs a name.',
            'Column 2 needs a name.',
            'There are two columns called task.',
            'The list column task needs at least one choice.',
            'Phase 1 of the list needs a name.',
            'Row 2 needs text in Task.',
        ]);
    });

    it('wants a task, not only phases', () => {
        const draft = ready();
        draft.rows = [draft.rows[0]];
        expect(problems(draft)).toContain('The template needs at least one task.');
    });

    it('refuses a value that is too long', () => {
        const draft = ready();
        draft.rows[1].values[1] = 'x'.repeat(5001);
        expect(problems(draft)).toEqual(['Row 2 has a value that is too long.']);
    });
});

describe('rows', () => {
    it('adds a task or a phase after a row, or at the end', () => {
        const draft = ready();
        const after = addRow(draft, false, 0);
        expect(after.rows.map(r => r.heading)).toEqual([true, false, false]);
        expect(after.rows[1].values).toEqual(['', '', '']);
        expect(after.rows[2].values[0]).toBe('Close the bridge');

        const end = addRow(draft, true);
        expect(end.rows.map(r => r.heading)).toEqual([true, false, true]);
        expect(draft.rows).toHaveLength(2);
    });

    it('moves a row up or down, and not off either end', () => {
        const draft = ready();
        expect(moveRow(draft, 1, -1).rows.map(r => r.heading)).toEqual([false, true]);
        expect(moveRow(draft, 0, -1)).toEqual(draft);
        expect(moveRow(draft, 1, 1)).toEqual(draft);
    });

    it('removes a row', () => {
        expect(removeRow(ready(), 0).rows.map(r => r.values[0])).toEqual(['Close the bridge']);
    });
});

describe('columns', () => {
    it('adds a column with a name that is free, and a blank value in every row', () => {
        const draft = ready();
        draft.columns[1].name = 'Column 4';
        const next = addColumn(draft);
        expect(next.columns[3].name).toBe('Column 5');
        expect(next.rows.every(r => r.values.length === 4)).toBe(true);
    });

    it('stops at the most columns a template may have', () => {
        let draft = ready();
        for (let i = 0; i < MAX_COLUMNS + 5; i++) draft = addColumn(draft);
        expect(draft.columns).toHaveLength(MAX_COLUMNS);
    });

    it('removes a column and its values, but never the first', () => {
        const next = removeColumn(ready(), 1);
        expect(next.columns.map(c => c.name)).toEqual(['Task', 'Due']);
        expect(next.rows[1].values).toEqual(['Close the bridge', '00:15']);
        expect(removeColumn(ready(), 0).columns).toHaveLength(3);
    });

    it('moves a column with its values, but not the first or onto the first', () => {
        const next = moveColumn(ready(), 2, -1);
        expect(next.columns.map(c => c.name)).toEqual(['Task', 'Due', 'Owner']);
        expect(next.rows[1].values).toEqual(['Close the bridge', '00:15', 'Police']);
        expect(moveColumn(ready(), 1, -1).columns.map(c => c.name)).toEqual(['Task', 'Owner', 'Due']);
        expect(moveColumn(ready(), 0, 1).columns.map(c => c.name)).toEqual(['Task', 'Owner', 'Due']);
        expect(moveColumn(ready(), 2, 1).columns.map(c => c.name)).toEqual(['Task', 'Owner', 'Due']);
    });
});

describe('helpers', () => {
    it('moves an item of a list', () => {
        expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
        expect(moveItem([1, 2, 3], 2, 1)).toEqual([1, 2, 3]);
        expect(moveItem([1, 2, 3], 5, -1)).toEqual([1, 2, 3]);
    });

    it('takes an example of a column from a task that has a value', () => {
        expect(exampleOf(ready(), 2)).toBe('00:15');
        expect(exampleOf(blankDraft(), 2)).toBe('');
    });
});

describe('a time after the start in a template', () => {
    it('is accepted when it can be read, or empty, and refused otherwise', () => {
        const draft = ready();
        draft.rows[1].values[2] = '00:30';
        expect(problems(draft)).toEqual([]);
        draft.rows[1].values[2] = '';
        expect(problems(draft)).toEqual([]);
        draft.rows[1].values[2] = 'soon';
        expect(problems(draft)).toEqual(['Row 2: Due is a time after the start, written like 00:30 or 1h30m.']);
    });
});

describe('a template in chosen channels', () => {
    it('needs a channel, and a name and description the TAK Server upload takes', () => {
        const draft = ready();
        expect(problems(draft, ['Police'])).toEqual([]);
        expect(problems(draft, [])).toEqual(['Choose at least one channel that can see the template.']);
        draft.name = "Bob's cordon";
        draft.description = 'Close; then check';
        expect(problems(draft, ['Police'])).toEqual([
            'The name has a character that a template in chosen channels cannot have, such as an apostrophe or a semicolon.',
            'The description has a character that a template in chosen channels cannot have, such as an apostrophe or a semicolon.',
        ]);
        // Nothing is asked of the name without channels: the ExCheck API takes it as it is
        expect(problems(draft)).toEqual([]);
    });

    it('takes letters of any language, digits, spaces and the punctuation the upload allows', () => {
        for (const text of ['Cordon & Evacuation', 'Whakaū (tāne) #1: road/bridge', 'A+B [x] {y} | z - 3.5 = ok!']) {
            expect(UPLOAD_SAFE.test(text)).toBe(true);
        }
        for (const text of ["it's", 'a;b', '50%', 'what?', '<b>', 'say "hi"']) {
            expect(UPLOAD_SAFE.test(text)).toBe(false);
        }
    });
});
describe('duplicating a row', () => {
    it('puts a copy right below with its own key, and leaves the original alone', () => {
        const draft = blankDraft();
        draft.rows[1].values[0] = 'Close the bridge';
        const next = duplicateRow(draft, 1);
        expect(next.rows).toHaveLength(draft.rows.length + 1);
        expect(next.rows[2].values).toEqual(next.rows[1].values);
        expect(next.rows[2].values).not.toBe(next.rows[1].values);
        expect(next.rows[2].key).not.toBe(next.rows[1].key);
        next.rows[2].values[0] = 'changed';
        expect(next.rows[1].values[0]).toBe('Close the bridge');
        expect(duplicateRow(draft, 99)).toBe(draft);
    });
});
describe('cells copied from a spreadsheet', () => {
    it('reads tabs and line breaks, Windows line endings and a closing line break', () => {
        expect(parseGrid('a\tb\r\nc\td\r\n')).toEqual([['a', 'b'], ['c', 'd']]);
        expect(parseGrid('one')).toEqual([['one']]);
        expect(parseGrid('a\t\tc\n')).toEqual([['a', '', 'c']]);
        expect(parseGrid('')).toEqual([]);
    });
    it('reads a quoted cell with a line break, a tab and a doubled quote in it', () => {
        expect(parseGrid('"two\nlines"\t"a ""quote"""\tplain\nnext\t\t')).toEqual([['two\nlines', 'a "quote"', 'plain'], ['next', '', '']]);
    });
    it('puts the cells into the tasks from where the user pasted, adding the tasks that are missing', () => {
        const draft = blankDraft();
        const next = pasteBlock(draft, 1, 0, [['Close the bridge', 'Police', '00:15'], ['Set up signs', 'NZTA', '00:30'], ['Brief the teams', '', '']]);
        expect(next.rows).toHaveLength(4);
        expect(next.rows[1].values).toEqual(['Close the bridge', 'Police', '00:15']);
        expect(next.rows[3].values).toEqual(['Brief the teams', '', '']);
        expect(next.rows[3].heading).toBe(false);
        // The draft that was given is not changed
        expect(draft.rows).toHaveLength(2);
    });
    it('starts at the column the user pasted in, drops cells past the last column, and only fills the text of a phase', () => {
        const draft = blankDraft();
        const next = pasteBlock(draft, 0, 1, [['Police', '00:15', 'dropped'], ['NZTA']]);
        // Row 0 is a phase: only its first column takes a value, and the paste did not start there
        expect(next.rows[0].values).toEqual(['Phase 1', '', '']);
        expect(next.rows[1].values).toEqual(['', 'NZTA', '']);
        const phase = pasteBlock(draft, 0, 0, [['Phase A', 'ignored']]);
        expect(phase.rows[0].values).toEqual(['Phase A', '', '']);
        expect(phase.rows[0].heading).toBe(true);
    });
    it('does nothing for an empty paste or a column that is not there', () => {
        const draft = blankDraft();
        expect(pasteBlock(draft, 0, 0, [])).toBe(draft);
        expect(pasteBlock(draft, 0, 9, [['x']])).toBe(draft);
    });
    it('does not go past the largest number of tasks', () => {
        const draft = blankDraft();
        const grid = Array.from({ length: MAX_TASKS + 50 }, (_, i) => [`task ${i}`]);
        expect(pasteBlock(draft, 1, 0, grid).rows).toHaveLength(MAX_TASKS);
    });
});
