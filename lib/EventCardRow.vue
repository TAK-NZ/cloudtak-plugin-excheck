<template>
    <div
        v-if='shown'
        class='checklist-row d-flex align-items-center gap-2 pt-2'
        :title='title'
    >
        <IconChecklist
            :size='16'
            stroke='1.5'
            class='text-secondary flex-shrink-0'
        />
        <div class='flex-grow-1'>
            <ProgressBar
                :done='done'
                :total='total'
            />
        </div>
        <span
            v-if='overdue'
            class='badge bg-red-lt flex-shrink-0'
        >{{ overdue }} overdue</span>
    </div>
</template>
<script setup lang='ts'>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { IconChecklist } from '@tabler/icons-vue';
import ProgressBar from './ProgressBar.vue';
import { linkedChecklists } from './eventLinks.ts';
import { clock } from './model.ts';
import type ProgressStore from './progressStore.ts';
import type { ChecklistProgress } from './types.ts';

const props = defineProps<{
    store: ProgressStore;
    /** The Event of the card */
    event: { id: string; metadata: Record<string, unknown> };
}>();

const uids = computed(() => linkedChecklists(props.event.metadata));
const progress = ref<Record<string, ChecklistProgress | undefined>>({});
let generation = 0;

async function load(only?: string): Promise<void> {
    const gen = ++generation;
    const wanted = only ? [only] : uids.value;
    const results = await Promise.all(wanted.map(async uid => [uid, await props.store.get(uid)] as const));
    if (gen !== generation && !only) return;
    const next = only ? { ...progress.value } : {};
    for (const [uid, value] of results) next[uid] = value;
    progress.value = next;
}

watch(uids, () => { void load(); }, { immediate: true });

const stop = props.store.onChange((uid) => {
    if (uids.value.includes(uid)) void load(uid);
});
onBeforeUnmount(() => {
    generation++;
    stop();
});

const read = computed(() => uids.value.map(uid => progress.value[uid]).filter((p): p is ChecklistProgress => p !== undefined));
const shown = computed(() => read.value.length > 0 && total.value > 0);
const total = computed(() => read.value.reduce((sum, p) => sum + p.total, 0));
const done = computed(() => read.value.reduce((sum, p) => sum + p.done, 0));
const overdue = computed(() => read.value.reduce((sum, p) => sum + p.overdue, 0));

/** When the progress was read, the oldest of the checklists of the Event */
const title = computed(() => {
    const times = read.value.map(p => Date.parse(p.read)).filter(t => !Number.isNaN(t));
    const oldest = times.length ? clock(new Date(Math.min(...times)).toISOString()) : '';
    const count = uids.value.length;
    return `${count === 1 ? 'Checklist' : `${count} checklists`}${oldest ? `, read at ${oldest}` : ''}`;
});
</script>
