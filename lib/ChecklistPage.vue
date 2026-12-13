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
                            @click='adding = true'
                        >
                            <IconPlus
                                :size='32'
                                stroke='1'
                            /><span class='mx-2'>Add a Task</span>
                        </div>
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
                @click='load(false)'
            />
        </template>
        <template #default>
            <TablerLoading
                v-if='loading && !checklist'
                desc='Loading checklist'
            />
            <div
                v-else-if='gone'
                class='py-4 text-center'
            >
                <div class='fw-semibold mb-1'>
                    This checklist was stopped
                </div>
                <div class='small text-secondary mb-3'>
                    It no longer exists on the TAK Server.
                </div>
                <button
                    class='btn btn-primary'
                    @click='router.replace({ name: LIST_ROUTE })'
                >
                    Back to checklists
                </button>
            </div>
            <TablerAlert
                v-else-if='!checklist && error'
                :err='error'
            />
            <div
                v-else-if='checklist'
                class='d-flex flex-column gap-2 pt-2'
            >
                <TablerAlert
                    v-if='error'
                    :err='error'
                />
                <div
                    v-if='notice'
                    class='alert alert-warning mb-0 d-flex align-items-start gap-2'
                    role='status'
                >
                    <span class='flex-grow-1'>{{ notice }}</span>
                    <button
                        type='button'
                        class='btn-close'
                        aria-label='Dismiss'
                        @click='notice = ""'
                    />
                </div>
                <div class='card'>
                    <div class='card-body p-2 d-flex flex-column gap-2'>
                        <ProgressBar
                            :done='progress.done'
                            :total='progress.total'
                        />
                        <div class='d-flex flex-wrap align-items-center gap-2'>
                            <span
                                v-if='progress.overdue'
                                class='badge bg-red-lt'
                            >{{ progress.overdue }} overdue</span>
                            <span
                                v-else-if='progress.total > 0 && progress.done === progress.total'
                                class='badge bg-green-lt'
                            >Complete</span>
                            <span
                                v-for='mission in checklist.details.missions'
                                :key='mission'
                                class='badge bg-blue-lt d-inline-flex align-items-center gap-1'
                            >
                                <IconCloudPin
                                    :size='14'
                                    stroke='1.5'
                                />{{ mission }}
                            </span>
                            <span class='small text-secondary'>
                                Started {{ when(checklist.details.startTime) }} by {{ checklist.details.creatorCallsign }}
                            </span>
                        </div>
                        <div
                            v-if='checklist.details.description'
                            class='small text-secondary text-break'
                            v-text='checklist.details.description'
                        />
                        <div class='small text-secondary d-flex align-items-center gap-1'>
                            <IconAccessPoint
                                :size='16'
                                :class='refreshFailed ? "text-warning" : "text-success"'
                                stroke='1.5'
                            />
                            <span v-if='refreshFailed'>Could not refresh. Showing what was read at {{ readClock }}.</span>
                            <span v-else>Read at {{ readClock }}, refreshed every {{ POLL_MS / 1000 }} seconds.</span>
                        </div>
                    </div>
                </div>
                <TablerPillGroup
                    v-model='filter'
                    :options='[
                        { value: "all", label: `All ${counts.all}` },
                        { value: "open", label: `Open ${counts.open}` },
                        { value: "overdue", label: `Overdue ${counts.overdue}` },
                        { value: "done", label: `Done ${counts.done}` },
                    ]'
                />
                <TablerNone
                    v-if='!shown.length'
                    label='Tasks'
                    :create='false'
                />
                <template
                    v-for='section in shown'
                    :key='section.key'
                >
                    <div
                        v-if='section.heading'
                        class='fw-semibold text-uppercase small text-secondary pt-2 px-1'
                        v-text='section.heading'
                    />
                    <TaskCard
                        v-for='task in section.tasks'
                        :key='task.uid'
                        :task='task'
                        :columns='checklist.columns'
                        :expanded='open === task.uid'
                        :busy='saving.has(task.uid)'
                        :now='now'
                        @expand='open = open === task.uid ? "" : task.uid'
                        @toggle='toggle(task)'
                        @save='(edit) => saveChange(task, edit)'
                    />
                </template>
            </div>
        </template>
    </MenuTemplate>
    <AddTaskDialog
        v-if='adding && checklist'
        :relay='relay'
        :checklist='checklist'
        :columns='checklist.columns'
        @close='adding = false'
        @added='added'
    />
    <LinkDialog
        v-if='linking && checklist'
        :relay='relay'
        :checklist='checklist.details.uid'
        :current='checklist.details.missions'
        :missions='missions'
        @close='linking = false'
        @changed='load(true)'
    />
    <SaveTemplateDialog
        v-if='savingTemplate && checklist'
        :relay='relay'
        :checklist='checklist'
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
import { TablerAlert, TablerDropdown, TablerIconButton, TablerLoading, TablerNone, TablerPillGroup, TablerRefreshButton } from '@tak-ps/vue-tabler';
import {
    IconAccessPoint, IconCloudPin, IconDotsVertical, IconDownload, IconFile, IconPlus, IconTemplate, IconTrash,
} from '@tabler/icons-vue';
import MenuTemplate from '../../../src/components/CloudTAK/util/MenuTemplate.vue';
import ProgressBar from './ProgressBar.vue';
import TaskCard from './TaskCard.vue';
import AddTaskDialog from './AddTaskDialog.vue';
import LinkDialog from './LinkDialog.vue';
import SaveTemplateDialog from './SaveTemplateDialog.vue';
import StopDialog from './StopDialog.vue';
import { LIST_ROUTE, POLL_MS } from './constants.ts';
import { reportCSV, templateCSV, fileName } from './csv.ts';
import { saveBlob } from './host.ts';
import {
    completeTask, filterCounts, progressOf, reopenTask, sections, taskSignature, withNotes, withValues, when,
} from './model.ts';
import type { Filter } from './model.ts';
import { RelayError } from './relay.ts';
import type ExCheckRelay from './relay.ts';
import type { Checklist, ChecklistTask, DataSyncChoice } from './types.ts';

const props = defineProps<{ api: PluginAPI; relay: ExCheckRelay }>();

const route = useRoute();
const router = useRouter();

const uid = computed(() => String(route.params.uid));
const checklist = ref<Checklist | undefined>();
const loading = ref(true);
const error = ref<Error | undefined>();
const notice = ref('');
const gone = ref(false);
const refreshFailed = ref(false);
const readAt = ref<Date | undefined>();
const filter = ref<Filter>('all');
const open = ref('');
const saving = ref<Set<string>>(new Set());
const now = ref(Date.now());
const missions = ref<DataSyncChoice[]>([]);
const callsign = ref('CloudTAK User');

const adding = ref(false);
const linking = ref(false);
const savingTemplate = ref(false);
const stopping = ref(false);

let generation = 0;
let poll: ReturnType<typeof setInterval> | undefined;
let tick: ReturnType<typeof setInterval> | undefined;
let unsubscribe: (() => void) | undefined;

const progress = computed(() => checklist.value ? progressOf(checklist.value, now.value) : { total: 0, done: 0, overdue: 0 });
const counts = computed(() => checklist.value ? filterCounts(checklist.value, now.value) : { all: 0, open: 0, overdue: 0, done: 0 });
const shown = computed(() => checklist.value ? sections(checklist.value, filter.value, now.value) : []);
const readClock = computed(() => readAt.value ? readAt.value.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '');

function asError(err: unknown): Error {
    return err instanceof Error ? err : new Error(String(err));
}

/** Read the checklist. A silent read (the timer, or after a change) keeps what is on screen when it fails */
async function load(silent: boolean): Promise<void> {
    const gen = ++generation;
    if (!silent) loading.value = true;
    try {
        const next = await props.relay.checklist(uid.value);
        if (gen !== generation) return;

        // A task that is being saved stays as it is on screen until its save is done
        if (saving.value.size && checklist.value) {
            const mine = new Map(checklist.value.tasks.map(task => [task.uid, task]));
            next.tasks = next.tasks.map(task => saving.value.has(task.uid) ? (mine.get(task.uid) ?? task) : task);
        }

        checklist.value = next;
        readAt.value = new Date();
        now.value = Date.now();
        error.value = undefined;
        refreshFailed.value = false;
        gone.value = false;
    } catch (err) {
        if (gen !== generation) return;
        if (err instanceof RelayError && err.status === 404) {
            gone.value = true;
        } else if (silent && checklist.value) {
            refreshFailed.value = true;
        } else {
            error.value = asError(err);
        }
    } finally {
        if (gen === generation) loading.value = false;
    }
}

function replace(task: ChecklistTask): void {
    if (!checklist.value) return;
    checklist.value = {
        ...checklist.value,
        tasks: checklist.value.tasks.map(existing => existing.uid === task.uid ? task : existing),
    };
}

/**
 * Save a change to a task. The task is read from the TAK Server first and the change is only sent when nobody changed
 * it since it was loaded, because the server keeps the whole task as sent and the last write wins
 */
async function change(task: ChecklistTask, next: ChecklistTask): Promise<void> {
    if (!checklist.value || saving.value.has(task.uid)) return;

    saving.value = new Set(saving.value).add(task.uid);
    error.value = undefined;
    replace(next);

    try {
        const current = await props.relay.task(uid.value, task.uid);
        if (taskSignature(current) !== taskSignature(task)) {
            replace(current);
            notice.value = `"${current.values[0] || 'A task'}" was changed by someone else. It was refreshed and your change was not saved.`;
            return;
        }
        await props.relay.putTask(uid.value, next);
        notice.value = '';
    } catch (err) {
        replace(task);
        if (err instanceof RelayError && err.status === 404) {
            notice.value = 'That task no longer exists. The checklist was refreshed.';
            await load(true);
        } else {
            error.value = asError(err);
        }
    } finally {
        const rest = new Set(saving.value);
        rest.delete(task.uid);
        saving.value = rest;
    }
}

async function toggle(task: ChecklistTask): Promise<void> {
    const done = task.status === 'Complete' || task.status === 'Complete (late)';
    await change(task, done ? reopenTask(task) : completeTask(task, callsign.value));
}

async function saveChange(task: ChecklistTask, edit: { notes: string; values: string[] }): Promise<void> {
    await change(task, withValues(withNotes(task, edit.notes), edit.values));
}

/**
 * A task that was added is read back. The TAK Server answers that it saved the task, so a task that is still not in the
 * checklist after a moment is shown as a warning, not left to look as if it was never added
 */
async function added(taskUid: string): Promise<void> {
    adding.value = false;
    for (let attempt = 0; attempt < 3; attempt++) {
        await load(true);
        if (checklist.value?.tasks.some(task => task.uid === taskUid)) return;
        await new Promise(resolve => setTimeout(resolve, 1500));
    }
    notice.value = 'The TAK Server saved the new task but does not list it in the checklist.';
}

function templateSaved(): void {
    savingTemplate.value = false;
    notice.value = 'Saved as a template. It is in the Templates list.';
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

function visible(): void {
    if (!document.hidden) void load(true);
}

onMounted(async () => {
    const sub = props.api.missions.subscribed().subscribe((list) => {
        missions.value = list;
    });
    unsubscribe = () => sub.unsubscribe();

    void props.api.profile.get('tak_callsign').then((value) => {
        if (typeof value === 'string' && value) callsign.value = value;
    });

    poll = setInterval(() => {
        if (!document.hidden && saving.value.size === 0) void load(true);
    }, POLL_MS);
    // Overdue is worked out against the clock, so the clock moves even when nothing is read
    tick = setInterval(() => { now.value = Date.now(); }, 30000);
    document.addEventListener('visibilitychange', visible);

    await load(false);
});

onBeforeUnmount(() => {
    generation++;
    unsubscribe?.();
    if (poll) clearInterval(poll);
    if (tick) clearInterval(tick);
    document.removeEventListener('visibilitychange', visible);
});
</script>
