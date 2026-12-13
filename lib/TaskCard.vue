<template>
    <div
        class='task border rounded p-2 d-flex flex-column gap-2'
        :class='{ "task-late": overdue, "task-open": expanded }'
        :style='accent'
    >
        <div class='d-flex align-items-start gap-2'>
            <button
                class='btn btn-icon check flex-shrink-0'
                :class='done ? "btn-success" : overdue ? "btn-outline-danger" : "btn-outline-secondary"'
                :title='done ? "Reopen" : "Mark complete"'
                :aria-label='done ? `Reopen ${title}` : `Mark ${title} complete`'
                :disabled='busy'
                @click='emit("toggle")'
            >
                <IconCheck
                    v-if='done'
                    :size='22'
                    stroke='2'
                />
                <IconCircle
                    v-else
                    :size='22'
                    stroke='1.5'
                />
            </button>
            <div
                class='flex-grow-1 cursor-pointer'
                style='min-width: 0'
                role='button'
                tabindex='0'
                :aria-expanded='expanded'
                @click='emit("expand")'
                @keydown.enter.prevent='emit("expand")'
            >
                <div
                    class='fw-semibold text-break'
                    :class='{ "text-decoration-line-through text-secondary": done }'
                    v-text='title'
                />
                <div
                    v-if='details.length || due'
                    class='small text-secondary text-break'
                >
                    <template
                        v-for='(detail, i) in details'
                        :key='detail.name'
                    >
                        <span v-if='i > 0'> • </span>{{ detail.name }}: {{ detail.value }}
                    </template>
                    <template v-if='due'>
                        <span v-if='details.length'> • </span>{{ due }}
                    </template>
                </div>
                <div
                    v-if='task.completeBy'
                    class='small text-secondary'
                >
                    {{ task.completeBy }}<template v-if='completedAt'>
                        at {{ completedAt }}
                    </template>
                </div>
            </div>
            <div class='d-flex flex-column align-items-end gap-1'>
                <span
                    class='badge'
                    :class='badge.class'
                    v-text='badge.label'
                />
                <IconNote
                    v-if='task.notes'
                    :size='18'
                    stroke='1.5'
                    class='text-secondary'
                    title='Has notes'
                />
            </div>
        </div>
        <div
            v-if='expanded'
            class='d-flex flex-column gap-2 border-top pt-2'
        >
            <div :class='wide ? "edit-grid" : "d-flex flex-column gap-2"'>
                <template
                    v-for='(column, i) in columns'
                    :key='i'
                >
                    <div v-if='column.editable'>
                        <label
                            class='small text-secondary'
                            :for='`excheck-${task.uid}-${i}`'
                        >{{ column.name }}</label>
                        <select
                            v-if='column.type === "List"'
                            :id='`excheck-${task.uid}-${i}`'
                            v-model='values[i]'
                            class='form-select'
                        >
                            <option value=''>
                                (none)
                            </option>
                            <option
                                v-for='item in column.items'
                                :key='item'
                                :value='item'
                            >
                                {{ item }}
                            </option>
                        </select>
                        <input
                            v-else
                            :id='`excheck-${task.uid}-${i}`'
                            v-model='values[i]'
                            class='form-control'
                            :type='column.type === "Integer" ? "number" : "text"'
                        >
                    </div>
                </template>
                <div :class='{ "edit-notes": wide }'>
                    <label
                        class='small text-secondary'
                        :for='`excheck-${task.uid}-notes`'
                    >Notes</label>
                    <textarea
                        :id='`excheck-${task.uid}-notes`'
                        v-model='notes'
                        class='form-control'
                        rows='2'
                    />
                </div>
            </div>
            <div class='d-flex gap-2'>
                <button
                    class='btn flex-grow-1'
                    :class='done ? "btn-outline-secondary" : "btn-primary"'
                    :disabled='busy'
                    @click='emit("toggle")'
                >
                    {{ done ? 'Reopen' : 'Mark complete' }}
                </button>
                <button
                    class='btn btn-outline-secondary'
                    :disabled='busy || !changed'
                    @click='save'
                >
                    Save changes
                </button>
            </div>
            <div class='small text-secondary'>
                Saving sends the whole task to the TAK Server. If someone else changed it first, it is refreshed and nothing is overwritten.
            </div>
        </div>
    </div>
</template>
<script setup lang='ts'>
import { computed, ref, watch } from 'vue';
import { IconCheck, IconCircle, IconNote } from '@tabler/icons-vue';
import { clock, dueAt, dueLabel, isDone, isOverdue, taskDetails, taskTitle } from './model.ts';
import type { DueContext } from './model.ts';
import type { ChecklistColumn, ChecklistTask } from './types.ts';

const props = defineProps<{
    task: ChecklistTask;
    columns: ChecklistColumn[];
    expanded: boolean;
    busy: boolean;
    now: number;
    /** What a due time that is relative to the start is worked out from */
    context?: DueContext;
    /** Drawn in a wide place: the fields of a task are laid out in columns */
    wide?: boolean;
}>();
const emit = defineEmits<{
    (e: 'toggle'): void;
    (e: 'expand'): void;
    (e: 'save', change: { notes: string; values: string[] }): void;
}>();

const notes = ref(props.task.notes ?? '');
const values = ref<string[]>([...props.task.values]);

// A task that changed on the server replaces what is being edited only when the user has not started on it
watch(() => props.task, (next, previous) => {
    if (notes.value === (previous.notes ?? '') && values.value.join('\n') === previous.values.join('\n')) {
        notes.value = next.notes ?? '';
        values.value = [...next.values];
    }
});

const done = computed(() => isDone(props.task));
const overdue = computed(() => isOverdue(props.task, props.now, props.context));
const title = computed(() => taskTitle(props.task));
const details = computed(() => taskDetails(props.task, props.columns));
const completedAt = computed(() => clock(props.task.completeDTG));
const changed = computed(() => notes.value !== (props.task.notes ?? '') || values.value.join('\n') !== props.task.values.join('\n'));

const due = computed(() => {
    const at = dueAt(props.task, props.context);
    if (at === undefined) return props.task.dueRelativeTime ? `due ${props.task.dueRelativeTime}` : '';
    return dueLabel(at, props.now, done.value);
});
const badge = computed(() => {
    if (overdue.value) return { label: 'Overdue', class: 'bg-red-lt' };

    const status = props.task.status ?? 'Pending';
    const classes: Record<string, string> = {
        'Pending': 'bg-secondary-lt',
        'Complete': 'bg-green-lt',
        'Complete (late)': 'bg-yellow-lt',
        'Late': 'bg-red-lt',
    };
    return { label: status, class: classes[status] || 'bg-secondary-lt' };
});

/** The colour the checklist gives the task, as a stripe on its left edge. Only a plain hex colour is used */
const accent = computed(() => /^#[0-9a-fA-F]{3,8}$/.test(props.task.bgColor) ? `border-left: 4px solid ${props.task.bgColor} !important` : '');

function save(): void {
    emit('save', { notes: notes.value, values: values.value });
}
</script>
<style scoped>
.check {
    width: 44px;
    height: 44px;
    padding: 0;
    display: inline-flex;
    align-items: center;
    justify-content: center;
}
/* The fields of a task in as many columns as the width holds, with the notes across all of them */
.edit-grid {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(220px, 1fr));
    gap: 0.5rem;
}
.edit-notes {
    grid-column: 1 / -1;
}
.task-late {
    border-color: rgba(var(--tblr-danger-rgb), 0.5) !important;
}
.task-open {
    border-color: rgba(var(--tblr-primary-rgb), 0.6) !important;
}
</style>
