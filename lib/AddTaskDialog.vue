<template>
    <TablerModal size='lg'>
        <div class='modal-status bg-blue' />
        <button
            type='button'
            class='btn-close'
            aria-label='Close'
            @click='emit("close")'
        />
        <div class='modal-header text-body'>
            <div class='modal-title'>
                Add a task
            </div>
        </div>
        <div class='modal-body text-body'>
            <TablerAlert
                v-if='error'
                :err='error'
            />
            <div class='row g-2'>
                <div
                    v-for='(column, i) in columns'
                    :key='i'
                    class='col-12'
                >
                    <label
                        class='form-label'
                        :for='`excheck-add-${i}`'
                    >{{ column.name }}</label>
                    <select
                        v-if='column.type === "List"'
                        :id='`excheck-add-${i}`'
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
                        :id='`excheck-add-${i}`'
                        v-model='values[i]'
                        class='form-control'
                        :type='column.type === "Integer" ? "number" : "text"'
                        :placeholder='example(i) ? `For example ${example(i)}` : ""'
                        @keyup.enter='add'
                    >
                    <div
                        v-if='hint(column.type)'
                        class='small text-secondary mt-1'
                    >
                        {{ hint(column.type) }}
                    </div>
                </div>
            </div>
            <div class='d-flex mt-3'>
                <button
                    class='btn btn-secondary'
                    @click='emit("close")'
                >
                    Cancel
                </button>
                <button
                    class='btn btn-primary ms-auto'
                    :disabled='busy || !(values[0] || "").trim()'
                    @click='add'
                >
                    {{ busy ? 'Adding' : 'Add task' }}
                </button>
            </div>
        </div>
    </TablerModal>
</template>
<script setup lang='ts'>
import { ref } from 'vue';
import { TablerAlert, TablerModal } from '@tak-ps/vue-tabler';
import { newTask } from './model.ts';
import type ExCheckRelay from './relay.ts';
import type { Checklist, ChecklistColumn } from './types.ts';

const props = defineProps<{ relay: ExCheckRelay; checklist: Checklist; columns: ChecklistColumn[] }>();
const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'added', uid: string): void;
}>();

const values = ref<string[]>(props.columns.map(() => ''));

/** A value of the column in a task that is already there, so a new one is written the same way */
function example(column: number): string {
    for (const task of props.checklist.tasks) {
        if (task.lineBreak) continue;
        const value = (task.values[column] ?? '').trim();
        if (value) return value;
    }
    return '';
}

function hint(type: ChecklistColumn['type']): string {
    if (type === 'RelativeTime') return 'A time after the start of the checklist, written like the other tasks.';
    if (type === 'ActualTime') return 'A date and time, written like the other tasks.';
    if (type === 'Integer') return 'A whole number.';
    return '';
}
const busy = ref(false);
const error = ref<Error | undefined>();

async function add(): Promise<void> {
    if (busy.value || !(values.value[0] || '').trim()) return;
    busy.value = true;
    error.value = undefined;
    try {
        const task = newTask(props.checklist, values.value);
        await props.relay.putTask(props.checklist.details.uid, task);
        emit('added', task.uid);
    } catch (err) {
        error.value = err instanceof Error ? err : new Error(String(err));
    } finally {
        busy.value = false;
    }
}
</script>
