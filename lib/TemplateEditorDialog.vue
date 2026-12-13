<template>
    <TablerModal size='xl'>
        <div class='modal-status bg-blue' />
        <button
            type='button'
            class='btn-close'
            aria-label='Close'
            @click='requestClose'
        />
        <div class='modal-header text-body'>
            <div class='modal-title text-break'>
                {{ editing ? 'Edit template' : 'New template' }}<template v-if='draft && draft.name'>
                    : {{ draft.name }}
                </template>
            </div>
        </div>
        <div class='modal-body text-body editor-body'>
            <TablerLoading
                v-if='loading'
                desc='Loading template'
            />
            <TablerAlert
                v-else-if='!draft && error'
                :err='error'
            />
            <div
                v-else-if='draft'
                class='d-flex flex-column gap-3'
            >
                <TablerPillGroup
                    v-model='tab'
                    :options='[
                        { value: "details", label: "Details" },
                        { value: "columns", label: `Columns (${draft.columns.length})` },
                        { value: "tasks", label: `Tasks (${taskCount})` },
                        { value: "preview", label: "Preview" },
                    ]'
                />
                <TablerAlert
                    v-if='error'
                    :err='error'
                />
                <div
                    v-if='shownProblems.length'
                    class='alert alert-warning mb-0'
                    role='alert'
                >
                    <div class='fw-semibold mb-1'>
                        The template cannot be saved yet
                    </div>
                    <ul class='mb-0 ps-3'>
                        <li
                            v-for='p in shownProblems'
                            :key='p'
                            v-text='p'
                        />
                    </ul>
                </div>

                <div
                    v-show='tab === "details"'
                    class='row g-3'
                >
                    <div class='col-12 col-lg-6 d-flex flex-column gap-2'>
                        <TablerInput
                            v-model='draft.name'
                            label='Name'
                            :required='true'
                        />
                        <TablerInput
                            v-model='draft.description'
                            label='Description'
                        />
                        <label
                            v-if='editing'
                            class='form-check mb-0 mt-2'
                        >
                            <input
                                v-model='replaceOriginal'
                                class='form-check-input'
                                type='checkbox'
                                :disabled='busy || savedUid !== ""'
                            >
                            <span class='form-check-label'>Replace the original template</span>
                        </label>
                        <div
                            v-if='editing'
                            class='small text-secondary'
                        >
                            A template is saved as a new one and the original is deleted when this is ticked. Checklists that were started from it keep their own copy.
                        </div>
                    </div>
                    <div class='col-12 col-lg-6'>
                        <label class='form-label mb-1'>Channels</label>
                        <ChannelSelect
                            v-model='chosen'
                            :options='channels'
                            :disabled='busy || savedUid !== ""'
                        />
                        <div class='small text-secondary mt-1'>
                            Only people in these channels see the template.
                            <template v-if='editing && known === undefined'>
                                The channels of the original are not known (it was made in ATAK or WinTAK, or before CloudTAK kept them), so choose them again.
                            </template>
                            <template v-else-if='editing && left.length'>
                                The original is also in {{ left.join(", ") }}, which you cannot write to, so the new template is not.
                            </template>
                            <template v-else-if='editing'>
                                These are the channels of the original.
                            </template>
                        </div>
                    </div>
                </div>

                <div v-show='tab === "columns"'>
                    <div class='d-flex align-items-center gap-2 mb-2'>
                        <div class='small text-secondary flex-grow-1'>
                            The first column holds the text of each task. A column that people can change is one they fill in while the checklist runs.
                        </div>
                        <button
                            class='btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1'
                            :disabled='draft.columns.length >= MAX_COLUMNS'
                            @click='draft = addColumn(draft)'
                        >
                            <IconPlus
                                :size='16'
                                stroke='1.5'
                            />Add column
                        </button>
                    </div>
                    <div class='table-responsive'>
                        <table class='table table-sm align-middle mb-0 columns-table'>
                            <thead>
                                <tr>
                                    <th>Name</th>
                                    <th>Type</th>
                                    <th class='text-center'>
                                        People can change it
                                    </th>
                                    <th>Choices, one on each line</th>
                                    <th />
                                </tr>
                            </thead>
                            <tbody>
                                <tr
                                    v-for='(c, i) in draft.columns'
                                    :key='c.key'
                                    class='column'
                                >
                                    <td>
                                        <input
                                            v-model='c.name'
                                            class='form-control form-control-sm'
                                            type='text'
                                            maxlength='200'
                                            :aria-label='`Name of column ${i + 1}`'
                                        >
                                    </td>
                                    <td>
                                        <select
                                            v-model='c.type'
                                            class='form-select form-select-sm'
                                            :aria-label='`Type of column ${i + 1}`'
                                        >
                                            <option
                                                v-for='t in COLUMN_TYPES'
                                                :key='t.value'
                                                :value='t.value'
                                                v-text='t.label'
                                            />
                                        </select>
                                    </td>
                                    <td class='text-center'>
                                        <input
                                            v-model='c.editable'
                                            class='form-check-input'
                                            type='checkbox'
                                            :aria-label='`People can change column ${i + 1} while the checklist runs`'
                                        >
                                    </td>
                                    <td>
                                        <textarea
                                            v-if='c.type === "List"'
                                            class='form-control form-control-sm'
                                            rows='3'
                                            :aria-label='`Choices of column ${i + 1}`'
                                            :value='c.items.join("\n")'
                                            @input='c.items = ($event.target as HTMLTextAreaElement).value.split("\n")'
                                        />
                                    </td>
                                    <td class='text-end'>
                                        <div class='row-actions'>
                                            <TablerIconButton
                                                title='Move column left'
                                                :disabled='i <= 1'
                                                @click='draft = moveColumn(draft, i, -1)'
                                            >
                                                <IconArrowUp
                                                    :size='18'
                                                    stroke='1.5'
                                                />
                                            </TablerIconButton>
                                            <TablerIconButton
                                                title='Move column right'
                                                :disabled='i === 0 || i >= draft.columns.length - 1'
                                                @click='draft = moveColumn(draft, i, 1)'
                                            >
                                                <IconArrowDown
                                                    :size='18'
                                                    stroke='1.5'
                                                />
                                            </TablerIconButton>
                                            <TablerIconButton
                                                title='Remove column'
                                                :disabled='i === 0'
                                                @click='draft = removeColumn(draft, i)'
                                            >
                                                <IconTrash
                                                    :size='18'
                                                    stroke='1.5'
                                                />
                                            </TablerIconButton>
                                        </div>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                <div v-show='tab === "tasks"'>
                    <div class='d-flex flex-wrap align-items-center gap-2 mb-2'>
                        <div class='small text-secondary flex-grow-1'>
                            Type in a cell. Enter goes to the cell below and adds a task at the end. Paste cells copied from a spreadsheet into the first cell they belong in.
                            A phase is a heading for the tasks after it. Tasks and phases can only be added here: a checklist that is running keeps the tasks it started with.
                        </div>
                        <button
                            class='btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1'
                            @click='addAtEnd(true)'
                        >
                            <IconPlus
                                :size='16'
                                stroke='1.5'
                            />Phase
                        </button>
                        <button
                            class='btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1'
                            @click='addAtEnd(false)'
                        >
                            <IconPlus
                                :size='16'
                                stroke='1.5'
                            />Task
                        </button>
                    </div>
                    <div class='table-responsive grid-wrap'>
                        <table class='table table-sm align-middle mb-0 tasks-grid'>
                            <thead>
                                <tr>
                                    <th class='num'>
                                        #
                                    </th>
                                    <th
                                        v-for='(c, ci) in draft.columns'
                                        :key='c.key'
                                        :class='{ "first-col": ci === 0 }'
                                        v-text='c.name || `Column ${ci + 1}`'
                                    />
                                    <th />
                                </tr>
                            </thead>
                            <tbody>
                                <tr
                                    v-for='(r, i) in draft.rows'
                                    :key='r.key'
                                    class='row-item'
                                    :class='{ "phase-row": r.heading }'
                                >
                                    <td class='num text-secondary small'>
                                        {{ i + 1 }}
                                    </td>
                                    <td
                                        v-if='r.heading'
                                        :colspan='draft.columns.length'
                                    >
                                        <input
                                            v-model='r.values[0]'
                                            class='form-control form-control-sm fw-semibold'
                                            type='text'
                                            maxlength='5000'
                                            placeholder='Phase'
                                            :aria-label='`Phase in row ${i + 1}`'
                                            :data-cell='`${i}-0`'
                                            @keydown.enter.prevent='enter($event, i, 0)'
                                            @paste='paste($event, i, 0)'
                                        >
                                    </td>
                                    <template v-else>
                                        <td
                                            v-for='(c, ci) in draft.columns'
                                            :key='c.key'
                                        >
                                            <select
                                                v-if='c.type === "List"'
                                                v-model='r.values[ci]'
                                                class='form-select form-select-sm'
                                                :aria-label='`${c.name} in row ${i + 1}`'
                                                :data-cell='`${i}-${ci}`'
                                                @keydown.enter.prevent='enter($event, i, ci)'
                                            >
                                                <option value=''>
                                                    None
                                                </option>
                                                <option
                                                    v-for='item in choices(c, r.values[ci])'
                                                    :key='item'
                                                    :value='item'
                                                    v-text='item'
                                                />
                                            </select>
                                            <input
                                                v-else
                                                v-model='r.values[ci]'
                                                class='form-control form-control-sm'
                                                type='text'
                                                maxlength='5000'
                                                :inputmode='c.type === "Integer" ? "numeric" : undefined'
                                                :placeholder='c.type === "RelativeTime" ? "00:30" : undefined'
                                                :aria-label='`${c.name} in row ${i + 1}`'
                                                :data-cell='`${i}-${ci}`'
                                                @keydown.enter.prevent='enter($event, i, ci)'
                                                @paste='paste($event, i, ci)'
                                            >
                                        </td>
                                    </template>
                                    <td class='text-end'>
                                        <div class='row-actions'>
                                            <TablerIconButton
                                                :title='r.heading ? "Move phase up" : "Move task up"'
                                                :disabled='i === 0'
                                                @click='draft = moveRow(draft, i, -1)'
                                            >
                                                <IconArrowUp
                                                    :size='16'
                                                    stroke='1.5'
                                                />
                                            </TablerIconButton>
                                            <TablerIconButton
                                                :title='r.heading ? "Move phase down" : "Move task down"'
                                                :disabled='i >= draft.rows.length - 1'
                                                @click='draft = moveRow(draft, i, 1)'
                                            >
                                                <IconArrowDown
                                                    :size='16'
                                                    stroke='1.5'
                                                />
                                            </TablerIconButton>
                                            <TablerIconButton
                                                title='Insert a task below'
                                                @click='draft = addRow(draft, false, i)'
                                            >
                                                <IconRowInsertBottom
                                                    :size='16'
                                                    stroke='1.5'
                                                />
                                            </TablerIconButton>
                                            <TablerIconButton
                                                :title='r.heading ? "Duplicate the phase" : "Duplicate the task"'
                                                @click='draft = duplicateRow(draft, i)'
                                            >
                                                <IconCopy
                                                    :size='16'
                                                    stroke='1.5'
                                                />
                                            </TablerIconButton>
                                            <TablerIconButton
                                                :title='r.heading ? "Delete the phase" : "Delete the task"'
                                                @click='draft = removeRow(draft, i)'
                                            >
                                                <IconTrash
                                                    :size='16'
                                                    stroke='1.5'
                                                />
                                            </TablerIconButton>
                                        </div>
                                    </td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                </div>

                <div v-show='tab === "preview"'>
                    <div class='small text-secondary mb-2'>
                        How the tasks look when the checklist runs. Nothing here can be changed.
                    </div>
                    <div class='d-flex flex-column gap-2'>
                        <template
                            v-for='section in previewSections'
                            :key='section.key'
                        >
                            <div
                                v-if='section.heading'
                                class='fw-semibold text-uppercase small text-secondary pt-2 px-1'
                                v-text='section.heading'
                            />
                            <TaskCard
                                v-for='task in section.tasks'
                                :key='task.uid'
                                :task='task'
                                :columns='preview.columns'
                                :expanded='false'
                                :busy='true'
                                :now='previewNow'
                                :context='undefined'
                                :wide='true'
                            />
                        </template>
                        <div
                            v-if='previewHidden'
                            class='small text-secondary'
                        >
                            And {{ previewHidden }} more.
                        </div>
                    </div>
                </div>
            </div>
        </div>
        <div class='modal-footer d-flex align-items-center gap-2'>
            <template v-if='confirmingClose'>
                <span class='me-auto'>Close without saving the changes?</span>
                <button
                    class='btn btn-secondary'
                    @click='confirmingClose = false'
                >
                    Keep editing
                </button>
                <button
                    class='btn btn-danger'
                    @click='emit("close")'
                >
                    Discard the changes
                </button>
            </template>
            <template v-else>
                <button
                    class='btn btn-secondary ms-auto'
                    @click='requestClose'
                >
                    Cancel
                </button>
                <button
                    class='btn btn-primary'
                    :disabled='busy || savedUid !== "" || !draft'
                    @click='save'
                >
                    {{ busy ? 'Saving' : 'Save template' }}
                </button>
            </template>
        </div>
    </TablerModal>
</template>
<script setup lang='ts'>
import { computed, nextTick, ref } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { TablerAlert, TablerIconButton, TablerInput, TablerLoading, TablerModal, TablerPillGroup } from '@tak-ps/vue-tabler';
import { IconArrowDown, IconArrowUp, IconCopy, IconPlus, IconRowInsertBottom, IconTrash } from '@tabler/icons-vue';
import ChannelSelect from './ChannelSelect.vue';
import TaskCard from './TaskCard.vue';
import {
    COLUMN_TYPES, MAX_COLUMNS, addColumn, addRow, duplicateRow, moveColumn, moveRow, parseGrid, pasteBlock, removeColumn, removeRow,
    templateFromDraft,
} from './editor.ts';
import { sections } from './model.ts';
import { useTemplateEditor } from './useTemplateEditor.ts';
import type ExCheckRelay from './relay.ts';
/** The most tasks the preview draws, so that a long template does not make the dialog slow */
const PREVIEW_MAX = 30;
const props = defineProps<{
    api: PluginAPI;
    relay: ExCheckRelay;
    /** The UID of the template to edit, empty for a new one */
    uid: string;
}>();
const emit = defineEmits<{
    (e: 'close'): void;
    /** The template was saved (and the original deleted, when asked) */
    (e: 'saved'): void;
}>();
const tab = ref<'details' | 'columns' | 'tasks' | 'preview'>('details');
const confirmingClose = ref(false);
const {
    editing, draft, loading, busy, error, replaceOriginal, savedUid, channels, chosen, known, left, shownProblems, dirty, choices, save,
} = useTemplateEditor(props.api, props.relay, () => props.uid, () => emit('saved'));
const taskCount = computed(() => draft.value ? draft.value.rows.filter(r => !r.heading).length : 0);
/** Close at once, or ask first when there are changes that would be lost */
function requestClose(): void {
    if (dirty.value) confirmingClose.value = true;
    else emit('close');
}
// The editor focuses cells by their place, which the grid marks on each of them
async function focusCell(row: number, column: number): Promise<void> {
    await nextTick();
    const found = document.querySelector<HTMLElement>(`.tasks-grid [data-cell="${row}-${column}"]`);
    found?.focus();
}
function addAtEnd(heading: boolean): void {
    if (!draft.value) return;
    draft.value = addRow(draft.value, heading);
    void focusCell(draft.value.rows.length - 1, 0);
}
/** Enter goes to the cell below, and adds a task when the cell was in the last row. Shift and Enter goes up */
function enter(event: KeyboardEvent, row: number, column: number): void {
    if (!draft.value) return;
    if (event.shiftKey) {
        void focusCell(Math.max(0, row - 1), column);
        return;
    }
    if (row >= draft.value.rows.length - 1) draft.value = addRow(draft.value, false);
    void focusCell(row + 1, column);
}
/** Cells copied from a spreadsheet are put into the tasks, from the cell they were pasted in. Text of one cell is pasted as usual */
function paste(event: ClipboardEvent, row: number, column: number): void {
    if (!draft.value) return;
    const text = event.clipboardData?.getData('text') ?? '';
    if (!/[\t\n]/.test(text.replace(/\n$/, ''))) return;
    event.preventDefault();
    const grid = parseGrid(text);
    draft.value = pasteBlock(draft.value, row, column, grid);
    void focusCell(Math.min(row + grid.length - 1, draft.value.rows.length - 1), column);
}
// The preview draws the tasks as a running checklist would, from the draft as it is now
const previewNow = Date.now();
const preview = computed(() => {
    const template = templateFromDraft(draft.value ?? { name: '', description: '', columns: [], rows: [] });
    return { ...template, tasks: template.tasks.map((task, i) => ({ ...task, uid: `preview-${i}`, status: 'Pending' as const })) };
});
const previewAll = computed(() => sections(preview.value, 'all', previewNow));
/** The first tasks of the template, in their sections, and how many are left out */
const previewSections = computed(() => {
    let left = PREVIEW_MAX;
    const out = [];
    for (const section of previewAll.value) {
        if (left <= 0) break;
        const tasks = section.tasks.slice(0, left);
        left -= tasks.length;
        out.push({ ...section, tasks });
    }
    return out;
});
const previewHidden = computed(() => previewAll.value.reduce((n, s) => n + s.tasks.length, 0) - previewSections.value.reduce((n, s) => n + s.tasks.length, 0));
</script>
<style scoped>
.editor-body {
    height: 65vh;
    overflow-y: auto;
}
.row-actions {
    display: flex;
    flex-wrap: nowrap;
    justify-content: flex-end;
    align-items: center;
}
.grid-wrap {
    max-height: 52vh;
    overflow: auto;
}
.tasks-grid thead th {
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--tblr-bg-surface, #fff);
}
.tasks-grid .num {
    width: 2.5rem;
}
.tasks-grid .first-col {
    min-width: 18rem;
}
.tasks-grid td {
    min-width: 8rem;
}
.tasks-grid td.num,
.tasks-grid td:last-child {
    min-width: 0;
}
.phase-row td {
    background: var(--tblr-blue-lt, rgba(32, 107, 196, 0.1));
}
.columns-table td {
    vertical-align: middle;
}
</style>
