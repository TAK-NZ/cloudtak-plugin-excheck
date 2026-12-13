<template>
    <div class='d-flex flex-column gap-3'>
        <div>
            <span class='fw-semibold'>{{ event.name }}</span> cannot move to <span class='fw-semibold'>{{ column.name }}</span>
            until its checklist{{ items.length === 1 ? ' is' : 's are' }} complete.
        </div>
        <div
            v-if='!rows.length'
            class='alert alert-success mb-0'
            role='status'
        >
            The checklists are complete now. Move the Event again.
        </div>
        <div
            v-for='item in rows'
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
                {{ rows.length ? 'Cancel' : 'Close' }}
            </button>
        </div>
        <ChecklistDialog
            v-if='opened'
            :api='api'
            :relay='relay'
            :uid='opened'
            @close='closed'
        />
    </div>
</template>
<script setup lang='ts'>
import { ref } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import ChecklistDialog from './ChecklistDialog.vue';
import ProgressBar from './ProgressBar.vue';
import { incomplete } from './gate.ts';
import type { GateItem } from './gate.ts';
import type ExCheckRelay from './relay.ts';
const props = defineProps<{
    /** The checklists that are not complete */
    items: GateItem[];
    event: { id: string; name: string };
    /** The Column the Event was moved to */
    column: { id: string; name: string };
    api: PluginAPI;
    relay: ExCheckRelay;
}>();
const emit = defineEmits<{
    (e: 'close'): void;
}>();
/** What is shown: the checklists as they were when the move was refused, read again after one is worked on */
const rows = ref<GateItem[]>(props.items);
/** The checklist that is open over this dialog. The page of a checklist in the app cannot be reached from the board */
const opened = ref<string | undefined>();
/** `5 tasks open, 2 overdue: Register residents, Open the welfare centre and 3 more` */
function summary(item: GateItem): string {
    const count = `${item.openCount} ${item.openCount === 1 ? 'task' : 'tasks'} open`;
    const late = item.overdue ? `, ${item.overdue} overdue` : '';
    const more = item.openCount > item.open.length ? ` and ${item.openCount - item.open.length} more` : '';
    return `${count}${late}: ${item.open.join(', ')}${more}`;
}
function open(uid: string): void {
    opened.value = uid;
}
/** The checklist was worked on, so what is open in it may have changed. One that is now complete (or was stopped) drops out */
async function closed(): Promise<void> {
    const uid = opened.value;
    opened.value = undefined;
    if (!uid) return;
    const [fresh] = await incomplete(props.relay, { excheck: { checklists: [uid] } });
    rows.value = rows.value.flatMap(row => row.uid !== uid ? [row] : fresh ? [fresh] : []);
}
</script>
