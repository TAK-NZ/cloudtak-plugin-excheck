<template>
    <TablerModal size='xl'>
        <div class='modal-status bg-blue' />
        <button
            type='button'
            class='btn-close'
            aria-label='Close'
            @click='emit("close")'
        />
        <div class='modal-header text-body'>
            <div
                class='modal-title text-break'
                v-text='view?.checklist ? view.checklist.details.name : "Checklist"'
            />
            <a
                class='btn btn-sm btn-outline-secondary ms-auto me-5'
                :href='href'
                target='_blank'
                rel='noopener'
                title='Open the checklist in the app, where its menu has the channels, Data Sync and the other actions'
            >Open in the app</a>
        </div>
        <div class='modal-body text-body'>
            <ChecklistView
                ref='view'
                :api='api'
                :relay='relay'
                :uid='uid'
                :wide='true'
                :show-events='false'
                leave-label='Close'
                @leave='emit("close")'
            />
        </div>
    </TablerModal>
</template>
<script setup lang='ts'>
import { computed, ref } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { TablerModal } from '@tak-ps/vue-tabler';
import ChecklistView from './ChecklistView.vue';
import { VIEW_PATH } from './constants.ts';
import type ExCheckRelay from './relay.ts';
const props = defineProps<{
    api: PluginAPI;
    relay: ExCheckRelay;
    /** The UID of the checklist to work on */
    uid: string;
}>();
const emit = defineEmits<{
    (e: 'close'): void;
}>();
/** The checklist is read, kept fresh and edited by the view, as on the page of the checklist in the app */
const view = ref<InstanceType<typeof ChecklistView> | null>(null);
const href = computed(() => VIEW_PATH.replace(':uid', encodeURIComponent(props.uid)));
</script>
