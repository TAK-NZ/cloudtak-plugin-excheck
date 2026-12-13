<template>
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
</template>
<script setup lang='ts'>
import { useRouter } from 'vue-router';
import { IconLayoutKanban } from '@tabler/icons-vue';
import { openInApp } from './openChecklist.ts';
const props = defineProps<{
    id: string;
    name: string;
}>();
const router = useRouter();
/** The page of the Event in the app, where its Checklists tab and section are */
function open(): void {
    openInApp(router, `/event/${encodeURIComponent(props.id)}`);
}
</script>
