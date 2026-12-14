<template>
    <div class='checklist-view'>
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
                @click='emit("leave")'
            >
                {{ leaveLabel }}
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
                        <MissionBadge
                            v-for='mission in checklist.details.missions'
                            :key='mission'
                            :name='mission'
                            :guid='guidOf(mission)'
                            :relay='relay'
                        />
                        <template v-if='showEvents'>
                            <EventBadge
                                v-for='event in linkedEvents'
                                :id='event.id'
                                :key='event.id'
                                :name='event.name'
                            />
                            <button
                                v-if='eventsLoaded && !linkedEvents.length'
                                type='button'
                                class='badge border-0 bg-secondary-lt cursor-pointer'
                                title='No Event of the Event Board has this checklist. Link it to one'
                                @click='emit("link-event")'
                            >
                                Not on an Event
                            </button>
                        </template>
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
                    :context='dueContext(checklist)'
                    :wide='wide'
                    @expand='open = open === task.uid ? "" : task.uid'
                    @toggle='toggle(task)'
                    @save='(edit) => saveChange(task, edit)'
                />
            </template>
        </div>
    </div>
</template>
<script setup lang='ts'>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { TablerAlert, TablerLoading, TablerNone, TablerPillGroup } from '@tak-ps/vue-tabler';
import { IconAccessPoint } from '@tabler/icons-vue';
import EventBadge from './EventBadge.vue';
import MissionBadge from './MissionBadge.vue';
import ProgressBar from './ProgressBar.vue';
import TaskCard from './TaskCard.vue';
import { POLL_MS, PUSH_DELAY_MS, TOOL } from './constants.ts';
import {
    completeTask, dueContext, filterCounts, progressOf, reopenTask, sections, taskSignature, withNotes, withValues, when,
} from './model.ts';
import type { Filter } from './model.ts';
import { hostTime } from './hostTime.ts';
import { eventsOf } from './eventLinks.ts';
import type { EventChoice } from './types.ts';
import { RelayError } from './relay.ts';
import type ExCheckRelay from './relay.ts';
import type { Checklist, ChecklistTask, DataSyncChoice } from './types.ts';

const props = withDefaults(defineProps<{
    api: PluginAPI;
    relay: ExCheckRelay;
    /** The UID of the checklist */
    uid: string;
    /** Drawn in a wide place, such as the dialog of an Event on the Event Board: the tasks use the width */
    wide?: boolean;
    /** Show the Events the checklist is on. Left out where the Event is the place it is drawn in */
    showEvents?: boolean;
    /** What the button on a checklist that was stopped says */
    leaveLabel?: string;
}>(), { wide: false, showEvents: true, leaveLabel: 'Back to checklists' });

const emit = defineEmits<{
    /** The checklist was stopped and the user chose to leave it */
    (e: 'leave'): void;
    /** The user chose to link the checklist to an Event */
    (e: 'link-event'): void;
}>();

const uid = computed(() => props.uid);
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

/** The Events that are going on and have this checklist, once they are read */
const events = ref<EventChoice[]>([]);
const eventsLoaded = ref(false);
const linkedEvents = computed(() => eventsOf(events.value, uid.value));
async function loadEvents(force: boolean): Promise<void> {
    try {
        events.value = await props.relay.events(force);
        eventsLoaded.value = true;
    } catch {
        // No Event is shown
        eventsLoaded.value = false;
    }
}

let generation = 0;
let poll: ReturnType<typeof setInterval> | undefined;
let tick: ReturnType<typeof setInterval> | undefined;
let unsubscribe: (() => void) | undefined;
let pushed: ReturnType<typeof setTimeout> | undefined;

const progress = computed(() => checklist.value ? progressOf(checklist.value, now.value) : { total: 0, done: 0, overdue: 0 });
const counts = computed(() => checklist.value ? filterCounts(checklist.value, now.value) : { all: 0, open: 0, overdue: 0, done: 0 });
const shown = computed(() => checklist.value ? sections(checklist.value, filter.value, now.value) : []);
const readClock = computed(() => readAt.value ? (hostTime(readAt.value, 'time') ?? readAt.value.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })) : '');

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
        if (err instanceof RelayError && err.status === 404 && await savedAnyway(task, next)) return;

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

/**
 * The TAK Server answers a save of a task with 404 when it could not notify a Data Sync the checklist is linked to, after it
 * has stored the task. So a 404 is only believed once the task is read again and is not as it was sent
 */
async function savedAnyway(task: ChecklistTask, next: ChecklistTask): Promise<boolean> {
    try {
        const current = await props.relay.task(uid.value, task.uid);
        if (taskSignature(current) !== taskSignature(next)) return false;
        replace(current);
        notice.value = 'The change is saved, but the TAK Server answered with an error afterwards. A Data Sync linked to this checklist may not show it yet.';
        return true;
    } catch {
        return false;
    }
}

async function toggle(task: ChecklistTask): Promise<void> {
    const done = task.status === 'Complete' || task.status === 'Complete (late)';
    await change(task, done ? reopenTask(task) : completeTask(task, callsign.value, new Date(), checklist.value ? dueContext(checklist.value) : undefined));
}

async function saveChange(task: ChecklistTask, edit: { notes: string; values: string[] }): Promise<void> {
    await change(task, withValues(withNotes(task, edit.notes), edit.values));
}

/**
 * The TAK Server said this checklist changed. Read it after a short wait, so that a run of changes is read once, and
 * not while a save of this page is under way: the change it announces is that save
 */
function changed(): void {
    if (pushed) clearTimeout(pushed);
    pushed = setTimeout(() => {
        pushed = undefined;
        if (saving.value.size) changed();
        else void load(true);
    }, PUSH_DELAY_MS);
}

/** The GUID of a Data Sync the user is subscribed to, by its name */
function guidOf(name: string): string | undefined {
    return missions.value.find(mission => mission.name === name)?.guid;
}

function visible(): void {
    if (!document.hidden) void load(true);
}

onMounted(async () => {
    void loadEvents(false);
    const sub = props.api.missions.subscribed().subscribe((list) => {
        missions.value = list;
    });
    unsubscribe = () => sub.unsubscribe();

    void props.api.profile.get('tak_callsign').then((value) => {
        if (typeof value === 'string' && value) callsign.value = value;
    });

    const push = props.api.missions.changes(TOOL).subscribe((change) => {
        if (change.name === uid.value) changed();
    });
    const stop = unsubscribe;
    unsubscribe = () => { stop?.(); push.unsubscribe(); };

    poll = setInterval(() => {
        if (!document.hidden && saving.value.size === 0) void load(true);
    }, POLL_MS);
    // Overdue is worked out against the clock, so the clock moves even when nothing is read
    tick = setInterval(() => { now.value = Date.now(); }, 30000);
    document.addEventListener('visibilitychange', visible);

    await load(false);
});

defineExpose({
    checklist,
    loading,
    load,
    loadEvents,
    /** A message above the checklist, such as what a change made from the page did */
    setNotice: (text: string) => { notice.value = text; },
});

onBeforeUnmount(() => {
    generation++;
    unsubscribe?.();
    if (pushed) clearTimeout(pushed);
    if (poll) clearInterval(poll);
    if (tick) clearInterval(tick);
    document.removeEventListener('visibilitychange', visible);
});
</script>
