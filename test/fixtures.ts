import type { Checklist, ChecklistColumn, ChecklistTask } from '../lib/types.ts';

export const COLUMNS: ChecklistColumn[] = [
    { name: 'Task', type: 'ShortString', width: 300, bgColor: '#ffffff', textColor: '#000000', editable: false, items: [] },
    { name: 'Owner', type: 'List', width: 120, bgColor: '#ffffff', textColor: '#000000', editable: true, items: ['Police', 'NZTA', 'IC'] },
    { name: 'Due', type: 'RelativeTime', width: 80, bgColor: '', textColor: '', editable: false, items: [] },
];

export function task(over: Partial<ChecklistTask> & { uid: string; number: number }): ChecklistTask {
    return { lineBreak: false, bgColor: '', values: ['A task', 'IC', 'T+00:10'], status: 'Pending', ...over };
}

/** Five tasks under two headings: one done, one done late, one pending and past due, one marked Late, one open */
export function checklist(): Checklist {
    return {
        details: {
            uid: 'c1',
            name: 'Waimakariri cordon',
            description: 'Rakaia bridge',
            startTime: '2026-12-12T09:40:00.000Z',
            templateName: 'Cordon and Evacuation',
            creatorUid: 'ANDROID-1',
            creatorCallsign: 'ALEX-IC',
            missions: ['Op Kauri'],
        },
        columns: COLUMNS.map(column => ({ ...column, items: [...column.items] })),
        tasks: [
            task({ uid: 'h1', number: 0, lineBreak: true, lineBreakText: 'Phase 1', values: ['Phase 1', '', ''], status: undefined }),
            task({ uid: 't1', number: 1, values: ['Close the bridge', 'Police', 'T+00:15'], status: 'Complete', completeBy: 'SAM', completeDTG: '2026-12-12T09:52:00.000Z' }),
            task({ uid: 't2', number: 2, values: ['Door-knock zone A', 'IC', 'T+00:30'], status: 'Complete (late)', completeBy: 'SAM' }),
            task({ uid: 'h2', number: 3, lineBreak: true, values: ['Phase 2', '', ''], status: undefined }),
            task({ uid: 't3', number: 4, values: ['Register residents', 'NZTA', 'T+00:45'], dueDTG: '2026-12-12T10:25:00.000Z' }),
            task({ uid: 't4', number: 5, values: ['Open the welfare centre', 'IC', 'T+01:00'], status: 'Late' }),
            task({ uid: 't5', number: 6, values: ['Hand over', 'IC', 'T+02:00'], dueDTG: '2026-12-12T11:40:00.000Z' }),
        ],
    };
}
