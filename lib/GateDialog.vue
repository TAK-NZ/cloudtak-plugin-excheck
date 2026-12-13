<template>
    <div class='d-flex flex-column gap-3'>
        <div>
            <span class='fw-semibold'>{{ event.name }}</span> cannot move to <span class='fw-semibold'>{{ column.name }}</span>
            until its checklist{{ items.length === 1 ? ' is' : 's are' }} complete.
        </div>
        <div
            v-for='item in items'
            :key='item.uid'
            class='gate-item border rounded p-2 d-flex flex-column gap-2'
        >
            <div class='d-flex align-items-center gap-2'>
                <span
                    class='fw-semibold flex-grow-1 text-break'
                    v-text='item.name'
                />
                <button
                    class='btn btn-sm btn-primary flex-shrink-0'
                    @click='open(item.uid)'
                >
                    Open checklist
                </button>
            </div>
            <div
                v-if='item.error'
                class='small text-danger'
            >
                It could not be read, so it is not known whether it is complete: {{ item.error }}
            </div>
            <template v-else>
                <ProgressBar
                    :done='item.done'
                    :total='item.total'
                />
                <div
                    class='small text-secondary text-break'
                    v-text='summary(item)'
                />
            </template>
        </div>
        <div class='d-flex'>
            <button
                class='btn btn-secondary'
                @click='emit("close")'
            >
                Cancel
            </button>
        </div>
    </div>
</template>
<script setup lang='ts'>
import { useRouter } from 'vue-router';
import ProgressBar from './ProgressBar.vue';
import { VIEW_ROUTE } from './constants.ts';
import type { GateItem } from './gate.ts';

defineProps<{
    /** The checklists that are not complete */
    items: GateItem[];
    event: { id: string; name: string };
    /** The Column the Event was moved to */
    column: { id: string; name: string };
}>();

const emit = defineEmits<{
    (e: 'close'): void;
}>();

const router = useRouter();

/** `5 tasks open, 2 overdue: Register residents, Open the welfare centre and 3 more` */
function summary(item: GateItem): string {
    const count = `${item.openCount} ${item.openCount === 1 ? 'task' : 'tasks'} open`;
    const late = item.overdue ? `, ${item.overdue} overdue` : '';
    const more = item.openCount > item.open.length ? ` and ${item.openCount - item.open.length} more` : '';
    return `${count}${late}: ${item.open.join(', ')}${more}`;
}

function open(uid: string): void {
    void router.push({ name: VIEW_ROUTE, params: { uid } });
    emit('close');
}
</script>
