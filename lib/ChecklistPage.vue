<template>
    <MenuTemplate :name='checklist ? checklist.details.name : "Checklist"'>
        <template #buttons>
            <TablerDropdown v-if='checklist'>
                <TablerIconButton title='More Options'>
                    <IconDotsVertical
                        :size='20'
                        stroke='1'
                    />
                </TablerIconButton>
                <template #dropdown>
                    <div class='col-12'>
                        <div
                            class='cursor-pointer col-12 cloudtak-hover d-flex align-items-center px-2 py-2'
                            @click='linking = true'
                        >
                            <IconCloudPin
                                :size='32'
                                stroke='1'
                            /><span class='mx-2'>Data Sync</span>
                        </div>
                        <div
                            class='cursor-pointer col-12 cloudtak-hover d-flex align-items-center px-2 py-2'
                            @click='linkingEvent = true'
                        >
                            <IconLayoutKanban
                                :size='32'
                                stroke='1'
                            /><span class='mx-2'>Event Board</span>
                        </div>
                        <div
                            class='cursor-pointer col-12 cloudtak-hover d-flex align-items-center px-2 py-2'
                            @click='editingChannels = true'
                        >
                            <IconUsersGroup
                                :size='32'
                                stroke='1'
                            /><span class='mx-2'>Channels</span>
                        </div>
                        <div
                            class='cursor-pointer col-12 cloudtak-hover d-flex align-items-center px-2 py-2'
                            @click='savingTemplate = true'
                        >
                            <IconTemplate
                                :size='32'
                                stroke='1'
                            /><span class='mx-2'>Save as Template</span>
                        </div>
                        <div
                            class='cursor-pointer col-12 cloudtak-hover d-flex align-items-center px-2 py-2'
                            @click='downloadRecord'
                        >
                            <IconDownload
                                :size='32'
                                stroke='1'
                            /><span class='mx-2'>Download Record (CSV)</span>
                        </div>
                        <div
                            class='cursor-pointer col-12 cloudtak-hover d-flex align-items-center px-2 py-2'
                            @click='downloadTemplate'
                        >
                            <IconFile
                                :size='32'
                                stroke='1'
                            /><span class='mx-2'>Download Template (CSV)</span>
                        </div>
                        <div
                            class='cursor-pointer col-12 cloudtak-hover d-flex align-items-center px-2 py-2 text-danger'
                            @click='stopping = true'
                        >
                            <IconTrash
                                :size='32'
                                stroke='1'
                            /><span class='mx-2'>Stop and Delete</span>
                        </div>
                    </div>
                </template>
            </TablerDropdown>
            <TablerRefreshButton
                :loading='loading'
                @click='view?.load(false)'
            />
        </template>
        <template #default>
            <ChecklistView
                ref='view'
                :api='api'
                :relay='relay'
                :uid='uid'
                @leave='router.replace({ name: LIST_ROUTE })'
                @link-event='linkingEvent = true'
            />
        </template>
    </MenuTemplate>
    <LinkDialog
        v-if='linking && checklist'
        :relay='relay'
        :checklist='checklist.details.uid'
        :current='checklist.details.missions'
        :missions='missions'
        @close='linking = false'
        @changed='view?.load(true)'
    />
    <LinkEventDialog
        v-if='linkingEvent && checklist'
        :relay='relay'
        :checklist='checklist.details.uid'
        :name='checklist.details.name'
        @close='linkingEvent = false'
        @changed='view?.loadEvents(true)'
    />
    <ChannelsDialog
        v-if='editingChannels && checklist'
        :relay='relay'
        :checklist='checklist.details.uid'
        :name='checklist.details.name'
        :available='channels'
        @close='editingChannels = false'
        @saved='channelsSaved'
    />
    <SaveTemplateDialog
        v-if='savingTemplate && checklist'
        :relay='relay'
        :checklist='checklist'
        :channels='channels'
        @close='savingTemplate = false'
        @saved='templateSaved'
    />
    <StopDialog
        v-if='stopping && checklist'
        :relay='relay'
        :checklist='checklist.details.uid'
        :name='checklist.details.name'
        @close='stopping = false'
        @download='downloadRecord'
        @stopped='stopped'
    />
</template>
<script setup lang='ts'>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { TablerDropdown, TablerIconButton, TablerRefreshButton } from '@tak-ps/vue-tabler';
import {
    IconCloudPin, IconDotsVertical, IconDownload, IconFile, IconLayoutKanban, IconTemplate, IconTrash, IconUsersGroup,
} from '@tabler/icons-vue';
import MenuTemplate from '../../../src/components/CloudTAK/util/MenuTemplate.vue';
import ChannelsDialog from './ChannelsDialog.vue';
import ChecklistView from './ChecklistView.vue';
import LinkDialog from './LinkDialog.vue';
import LinkEventDialog from './LinkEventDialog.vue';
import SaveTemplateDialog from './SaveTemplateDialog.vue';
import StopDialog from './StopDialog.vue';
import { LIST_ROUTE } from './constants.ts';
import { reportCSV, templateCSV, fileName } from './csv.ts';
import { saveBlob } from './host.ts';
import type ExCheckRelay from './relay.ts';
import type { DataSyncChoice } from './types.ts';

const props = defineProps<{ api: PluginAPI; relay: ExCheckRelay }>();

const route = useRoute();
const router = useRouter();

const uid = computed(() => String(route.params.uid));
/** The checklist itself is read, kept fresh and edited by the view, which the Event Board shows as well */
const view = ref<InstanceType<typeof ChecklistView> | null>(null);
const checklist = computed(() => view.value?.checklist);
const loading = computed(() => view.value?.loading ?? true);
const missions = ref<DataSyncChoice[]>([]);

const linking = ref(false);
const linkingEvent = ref(false);
const editingChannels = ref(false);
/** The channels the user is subscribed to and can write to */
const channels = ref<string[]>([]);
const savingTemplate = ref(false);
const stopping = ref(false);

let unsubscribe: (() => void) | undefined;

function channelsSaved(saved: string[]): void {
    editingChannels.value = false;
    view.value?.setNotice(`Only people in ${saved.join(', ')} see this checklist now.`);
}

function templateSaved(): void {
    savingTemplate.value = false;
    view.value?.setNotice('Saved as a template. It is in the Templates list.');
}

function stopped(): void {
    stopping.value = false;
    void router.replace({ name: LIST_ROUTE });
}

function download(text: string, name: string): void {
    saveBlob(new Blob([text], { type: 'text/csv;charset=utf-8' }), name);
}

function downloadRecord(): void {
    if (!checklist.value) return;
    download(reportCSV(checklist.value), fileName(`${checklist.value.details.name} record`, 'csv'));
}

function downloadTemplate(): void {
    if (!checklist.value) return;
    download(templateCSV(checklist.value), fileName(`${checklist.value.details.name} template`, 'csv'));
}

onMounted(() => {
    const sub = props.api.missions.subscribed().subscribe((list) => {
        missions.value = list;
    });
    unsubscribe = () => sub.unsubscribe();

    void props.api.packages.channels().then((list) => {
        channels.value = list;
    }).catch(() => {
        // The dialog then offers the channels of the checklist only
    });
});

onBeforeUnmount(() => {
    unsubscribe?.();
});
</script>
