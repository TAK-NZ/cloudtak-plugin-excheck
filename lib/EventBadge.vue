<template>
    <span class='d-inline-flex align-items-center gap-2'>
        <button
            type='button'
            class='badge border-0 d-inline-flex align-items-center gap-1 cursor-pointer bg-purple-lt'
            :title='`Open the Event ${name}`'
            @click.stop='open'
        >
            <IconLayoutKanban
                :size='14'
                stroke='1.5'
            />{{ name }}
        </button>
        <span
            v-if='note'
            class='small text-secondary'
            role='status'
            v-text='note'
        />
    </span>
</template>
<script setup lang='ts'>
import { useRouter } from 'vue-router';
import { IconLayoutKanban } from '@tabler/icons-vue';
import { openInApp } from './openChecklist.ts';
import { useOpenedNote } from './useOpenedNote.ts';
const props = defineProps<{
    id: string;
    name: string;
}>();
const router = useRouter();
const { note, track } = useOpenedNote();
/** The page of the Event in the app, where its Checklists tab and section are */
async function open(): Promise<void> {
    await track(openInApp(router, `/event/${encodeURIComponent(props.id)}`));
}
</script>
