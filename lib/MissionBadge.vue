<template>
    <span class='d-inline-flex align-items-center gap-2'>
        <button
            type='button'
            class='badge border-0 d-inline-flex align-items-center gap-1 cursor-pointer'
            :class='error ? "bg-red-lt" : "bg-blue-lt"'
            :title='error ? error : `Open the Data Sync ${name}`'
            :disabled='busy'
            @click.stop='open'
        >
            <IconCloudPin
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
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { IconCloudPin } from '@tabler/icons-vue';
import { openInApp } from './openChecklist.ts';
import { useOpenedNote } from './useOpenedNote.ts';
import type ExCheckRelay from './relay.ts';

const props = defineProps<{
    name: string;
    /** The GUID of the Data Sync when the app knows it, which is when the user is subscribed to it */
    guid?: string;
    /** Finds the GUID of a Data Sync the user is not subscribed to. The page of the Data Sync then offers to subscribe */
    relay: ExCheckRelay;
}>();

const router = useRouter();
const busy = ref(false);
const { note, track } = useOpenedNote();
const error = ref('');

async function open(): Promise<void> {
    if (busy.value) return;
    error.value = '';

    let guid = props.guid;
    if (!guid) {
        busy.value = true;
        try {
            guid = (await props.relay.dataSync(props.name)).guid;
        } catch (err) {
            error.value = `The Data Sync could not be opened: ${err instanceof Error ? err.message : String(err)}`;
            return;
        } finally {
            busy.value = false;
        }
    }

    await track(openInApp(router, `/menu/missions/${guid}`));
}
</script>
