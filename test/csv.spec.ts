import { describe, expect, it } from 'vitest';
import { cell, fileName, reportCSV, templateCSV } from '../lib/csv.ts';
import { checklist } from './fixtures.ts';

describe('cell', () => {
    it('quotes a cell with a comma, a quote or a line break', () => {
        expect(cell('plain')).toBe('plain');
        expect(cell('a, b')).toBe('"a, b"');
        expect(cell('say "hi"')).toBe('"say ""hi"""');
        expect(cell('one\ntwo')).toBe('"one\ntwo"');
    });
});

describe('templateCSV', () => {
    const lines = templateCSV(checklist()).split('\r\n');

    it('has the column names, then the format of each column, then a row per task', () => {
        expect(lines[0]).toBe(',Task,Owner,Due');
        expect(lines[1]).toBe(',type=ShortString|width=300|bgcolor=#ffffff|textcolor=#000000|editable=false,type=List|width=120|bgcolor=#ffffff|textcolor=#000000|editable=true,type=RelativeTime|width=80|editable=false');
        expect(lines).toHaveLength(2 + 7 + 1);
        expect(lines[lines.length - 1]).toBe('');
    });

    it('marks a heading row with break=true', () => {
        expect(lines[2]).toBe('break=true,Phase 1,,');
        expect(lines[3]).toBe(',Close the bridge,Police,T+00:15');
    });

    it('writes no key without a value, which the TAK Server cannot read', () => {
        expect(templateCSV(checklist())).not.toMatch(/(bgcolor|textcolor|width|type)=(\||,|\r)/);
    });

    it('keeps the first cell of a task row empty when it has nothing to format', () => {
        for (const line of lines.slice(3, 4)) expect(line.startsWith(',')).toBe(true);
    });
});

describe('reportCSV', () => {
    const lines = reportCSV(checklist()).split('\r\n');

    it('adds who completed each task and when, its due time and its notes', () => {
        expect(lines[0]).toBe('Task,Owner,Due,Status,Completed by,Completed at,Due,Notes');
        expect(lines[2]).toBe('Close the bridge,Police,T+00:15,Complete,SAM,2026-12-12T09:52:00.000Z,,');
    });

    it('keeps the heading rows', () => {
        expect(lines[1]).toBe('Phase 1,,,,,,,');
    });

    it('makes text that a spreadsheet would run as a formula harmless', () => {
        const list = checklist();
        list.tasks[1].values[0] = '=HYPERLINK("http://example.com")';
        list.tasks[1].notes = '+1 call';
        list.tasks[1].completeBy = '@SAM';
        const out = reportCSV(list).split('\r\n')[2];
        expect(out.startsWith('"\'=HYPERLINK(""http://example.com"")"')).toBe(true);
        expect(out).toContain(",'+1 call");
        expect(out).toContain(",'@SAM,");
    });
});

describe('fileName', () => {
    it('keeps a name that is safe and replaces what is not', () => {
        expect(fileName('Waimakariri cordon', 'csv')).toBe('Waimakariri cordon.csv');
        expect(fileName('a/b\\c:d*e', 'csv')).toBe('a_b_c_d_e.csv');
        expect(fileName('   ', 'csv')).toBe('checklist.csv');
        expect(fileName('x'.repeat(200), 'csv').length).toBe(84);
    });
});
