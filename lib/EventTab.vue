<template>
    <div
        class='d-flex flex-column gap-3'
        :class='embedded ? "pb-2" : "pt-2 pb-3 px-2"'
    >
        <div
            v-if='!embedded'
            class='d-flex flex-wrap align-items-center gap-2'
        >
            <div class='fw-semibold flex-grow-1'>
                Checklists of this Event
            </div>
            <button
                v-if='event.editable'
                class='btn btn-primary btn-sm'
                :disabled='loading || !templates.length || atLimit'
                @click='starting = true'
            >
                Start checklist
            </button>
            <button
                v-if='event.editable'
                class='btn btn-outline-secondary btn-sm'
                :disabled='loading || !candidates.length || atLimit'
                @click='linking = true'
            >
                Link existing
            </button>
        </div>
        <TablerAlert
            v-if='error'
            :err='error'
        />
        <TablerLoading
            v-if='loading && !loaded'
            desc='Loading checklists'
        />
        <template v-else>
            <TablerNone
                v-if='!uids.length'
                label='Checklists'
                :create='false'
            />
            <div
                v-else
                class='d-flex flex-column gap-3'
            >
                <div
                    v-for='row in rows'
                    :key='row.uid'
                    class='checklist border rounded p-2 d-flex align-items-center gap-2'
                    :class='{ "cursor-pointer": row.details }'
                    :role='row.details ? "button" : undefined'
                    :tabindex='row.details ? 0 : undefined'
                    @click='row.details && open(row.uid)'
                    @keydown.enter.prevent='row.details && open(row.uid)'
                >
                    <div class='flex-grow-1 d-flex flex-column gap-2'>
                        <template v-if='row.details'>
                            <span
                                class='fw-semibold text-break'
                                v-text='row.details.name'
                            />
                            <ProgressBar
                                v-if='progress[row.uid]'
                                :done='progress[row.uid]!.done'
                                :total='progress[row.uid]!.total'
                            />
                            <div class='d-flex flex-wrap align-items-center gap-2'>
                                <span
                                    v-if='progress[row.uid] && progress[row.uid]!.total > 0 && progress[row.uid]!.done === progress[row.uid]!.total'
                                    class='badge bg-green-lt'
                                >Complete</span>
                                <span
                                    v-else-if='progress[row.uid] && progress[row.uid]!.overdue'
                                    class='badge bg-red-lt'
                                >{{ progress[row.uid]!.overdue }} overdue</span>
                                <span class='small text-secondary'>
                                    {{ row.details.templateName }} • {{ when(row.details.startTime) }} • {{ row.details.creatorCallsign }}
                                </span>
                                <span
                                    v-if='gapOf(row.uid).length'
                                    class='badge bg-yellow-lt'
                                    :title='`People in ${gapOf(row.uid).join(", ")} see this Event, and this checklist is not in those channels, so they do not see it. Change its channels in its menu`'
                                >Not seen by {{ gapOf(row.uid).join(", ") }}</span>
                            </div>
                        </template>
                        <span
                            v-else
                            class='text-secondary'
                        >This checklist was stopped or you no longer have access to it.</span>
                    </div>
                    <button
                        v-if='event.editable'
                        class='btn btn-sm btn-outline-secondary flex-shrink-0'
                        :disabled='busy'
                        :title='`Remove the link to ${row.details ? row.details.name : "this checklist"}`'
                        @click.stop='unlink(row.uid)'
                    >
                        Unlink
                    </button>
                    <IconChevronRight
                        v-if='row.details'
                        :size='20'
                        stroke='1.5'
                        class='text-secondary flex-shrink-0'
                    />
                </div>
            </div>
        </template>
        <div
            v-if='!embedded'
            class='small text-secondary'
        >
            The link is kept in the metadata of the Event, under the key excheck. A checklist can be linked to several Events.
        </div>
    </div>
    <StartDialog
        v-if='starting'
        :relay='relay'
        :templates='templates'
        :missions='missions'
        :channels='channels'
        :callsign='callsign'
        :event-channels='eventNames'
        @close='starting = false'
        @started='started'
    />
    <ChecklistDialog
        v-if='viewing'
        :api='api'
        :relay='relay'
        :uid='viewing'
        @close='closeViewing'
    />
    <PickChecklistDialog
        v-if='linking'
        :title='`Link a checklist to ${event.name}`'
        :candidates='candidates'
        :busy='busy'
        :error='pickError'
        @close='linking = false'
        @pick='pick'
    />
</template>
<script setup lang='ts'>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { TablerAlert, TablerLoading, TablerNone } from '@tak-ps/vue-tabler';
import { IconChevronRight } from '@tabler/icons-vue';
import ChecklistDialog from './ChecklistDialog.vue';
import PickChecklistDialog from './PickChecklistDialog.vue';
import ProgressBar from './ProgressBar.vue';
import StartDialog from './StartDialog.vue';
import { MAX_LINKS, channelGap, linkedChecklists, withChecklist, withoutChecklist } from './eventLinks.ts';
import { PUSH_DELAY_MS, TOOL, VIEW_ROUTE } from './constants.ts';
import { openChecklist } from './openChecklist.ts';
import { when } from './model.ts';
import type ExCheckRelay from './relay.ts';
import type { ChecklistDetails, ChecklistProgress, DataSyncChoice, TemplateListItem } from './types.ts';

const props = defineProps<{
    api: PluginAPI;
    relay: ExCheckRelay;
    /** The Event this tab is on */
    event: { id: string; name: string; active: boolean; metadata: Record<string, unknown>; editable: boolean };
    /** Drawn inside the Details tab, which has its own heading and buttons: only the checklists are shown */
    embedded?: boolean;
    /** Makes the page read the Event again, which is what its count and the card of the board show. Called after a link is changed */
    refresh?: () => void;
}>();

const router = useRouter();

const loading = ref(false);
const loaded = ref(false);
const busy = ref(false);
const error = ref<Error | undefined>();
const pickError = ref<Error | undefined>();
const uids = ref<string[]>(linkedChecklists(props.event.metadata));
const all = ref<ChecklistDetails[]>([]);
const templates = ref<TemplateListItem[]>([]);
const progress = ref<Record<string, ChecklistProgress | undefined>>({});
const missions = ref<DataSyncChoice[]>([]);
const callsign = ref('CloudTAK User');
const channels = ref<string[]>([]);
const starting = ref(false);
const linking = ref(false);
/** The checklist that is open in the dialog, which is on the Event Board page where the app has no page for it */
const viewing = ref('');
/** The progress of the checklist is read again, as the tasks may have been ticked in the dialog */
function closeViewing(): void {
    const uid = viewing.value;
    viewing.value = '';
    if (uid) void loadProgress([uid], generation);
    props.refresh?.();
}

const PROGRESS_CONCURRENCY = 4;
let generation = 0;
let unsubscribe: (() => void) | undefined;
let pushed: ReturnType<typeof setTimeout> | undefined;
const changedUids = new Set<string>();

/** The channels of the Event, and of each checklist it links to, by name. A checklist the user cannot read has none known, and no warning */
const eventNames = ref<string[]>([]);
const checklistChannels = ref<Record<string, string[]>>({});
const gapOf = (uid: string): string[] => channelGap(eventNames.value, checklistChannels.value[uid]);
async function loadChannels(list: string[], gen: number): Promise<void> {
    try {
        const names = await props.relay.eventChannelNames(props.event.id);
        if (gen === generation) eventNames.value = names;
    } catch {
        // No warning then
    }
    await Promise.all(list.map(async (uid) => {
        try {
            const own = await props.relay.channels(uid);
            if (gen === generation) checklistChannels.value = { ...checklistChannels.value, [uid]: own };
        } catch {
            // A checklist that cannot be read has none to compare
        }
    }));
}
const rows = computed(() => uids.value.map(uid => ({ uid, details: all.value.find(c => c.uid === uid) })));
const candidates = computed(() => all.value.filter(c => !uids.value.includes(c.uid)));
const atLimit = computed(() => uids.value.length >= MAX_LINKS);
/** Whether the user may start or link a checklist now, and the same actions for a heading that has its own buttons */
const canStart = computed(() => props.event.editable && !loading.value && templates.value.length > 0 && !atLimit.value);
const canLink = computed(() => props.event.editable && !loading.value && candidates.value.length > 0 && !atLimit.value);
function openStart(): void {
    if (canStart.value) starting.value = true;
}
function openLink(): void {
    if (canLink.value) linking.value = true;
}
defineExpose({ canStart, canLink, openStart, openLink });

function asError(err: unknown): Error {
    return err instanceof Error ? err : new Error(String(err));
}

async function loadProgress(list: string[], gen: number): Promise<void> {
    const queue = [...list];
    const worker = async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
            try {
                const result = await props.relay.progress(next);
                if (gen === generation) progress.value = { ...progress.value, [next]: result };
            } catch {
                // No bar for this one
            }
        }
    };
    await Promise.all(Array.from({ length: Math.min(PROGRESS_CONCURRENCY, queue.length) }, worker));
}

/** The links of the Event are read from the server, the page may have been opened with metadata that has changed since */
async function reload(): Promise<void> {
    const gen = ++generation;
    loading.value = true;
    error.value = undefined;
    try {
        const [metadata, list, tpl] = await Promise.all([props.relay.eventMetadata(props.event.id), props.relay.active(), props.relay.templates()]);
        if (gen !== generation) return;
        uids.value = linkedChecklists(metadata);
        all.value = list;
        templates.value = tpl;
        loaded.value = true;
        loading.value = false;
        void loadChannels(uids.value.filter(uid => list.some(c => c.uid === uid)), gen);
        await loadProgress(uids.value.filter(uid => list.some(c => c.uid === uid)), gen);
    } catch (err) {
        if (gen !== generation) return;
        error.value = asError(err);
    } finally {
        if (gen === generation) loading.value = false;
    }
}

/** Change the links: the metadata is read again first, so that what someone else changed in it is kept */
async function writeLinks(change: (metadata: Record<string, unknown>) => Record<string, unknown>): Promise<void> {
    const current = await props.relay.eventMetadata(props.event.id);
    const next = change(current);
    if (next !== current) await props.relay.setEventMetadata(props.event.id, next);
    uids.value = linkedChecklists(next);
    props.refresh?.();
}

async function unlink(uid: string): Promise<void> {
    if (busy.value) return;
    busy.value = true;
    error.value = undefined;
    try {
        await writeLinks(metadata => withoutChecklist(metadata, uid));
    } catch (err) {
        error.value = asError(err);
    } finally {
        busy.value = false;
    }
}

async function pick(uid: string): Promise<void> {
    if (busy.value) return;
    busy.value = true;
    pickError.value = undefined;
    try {
        await writeLinks(metadata => withChecklist(metadata, uid));
        linking.value = false;
        await reload();
    } catch (err) {
        pickError.value = asError(err);
    } finally {
        busy.value = false;
    }
}

/** A checklist that was started is linked, and when that fails it still exists and is in the list of checklists */
async function started(uid: string): Promise<void> {
    starting.value = false;
    busy.value = true;
    error.value = undefined;
    try {
        await writeLinks(metadata => withChecklist(metadata, uid));
        open(uid);
    } catch (err) {
        error.value = new Error(`The checklist was started but could not be linked to the Event: ${asError(err).message}`);
    } finally {
        busy.value = false;
    }
}

/** In the app a checklist has its page. On the Event Board page it opens in a wide dialog, over the Event */
function open(uid: string): void {
    if (router.hasRoute(VIEW_ROUTE)) openChecklist(router, uid);
    else viewing.value = uid;
}

/** After a short wait the progress of the changed checklists of the Event is read, or the list when one is not known */
function changed(uid: string): void {
    if (!uids.value.includes(uid)) return;
    changedUids.add(uid);
    if (pushed) clearTimeout(pushed);
    pushed = setTimeout(async () => {
        pushed = undefined;
        const list = [...changedUids];
        changedUids.clear();
        if (loading.value) return;
        await loadProgress(list, generation);
    }, PUSH_DELAY_MS);
}

onMounted(async () => {
    const sub = props.api.missions.subscribed().subscribe((list) => {
        missions.value = list;
    });
    const push = props.api.missions.changes(TOOL).subscribe((change) => changed(change.name));
    unsubscribe = () => { sub.unsubscribe(); push.unsubscribe(); };

    void props.api.packages.channels().then((list) => {
        channels.value = list;
    }).catch(() => {
        // The dialog then says the user has no channel to write to
    });

    void props.api.profile.get('tak_callsign').then((value) => {
        if (typeof value === 'string' && value) callsign.value = value;
    });

    await reload();
});

onBeforeUnmount(() => {
    generation++;
    unsubscribe?.();
    if (pushed) clearTimeout(pushed);
});
</script>
