<template>
    <MenuTemplate name='Checklists'>
        <template #buttons>
            <TablerIconButton
                title='Start Checklist'
                :disabled='!templates.length'
                @click='startFor("")'
            >
                <IconPlayerPlay
                    :size='32'
                    stroke='1'
                />
            </TablerIconButton>
            <TablerIconButton
                title='New Template'
                @click='newTemplate'
            >
                <IconFilePlus
                    :size='32'
                    stroke='1'
                />
            </TablerIconButton>
            <TablerIconButton
                title='Upload Template'
                @click='uploading = true'
            >
                <IconUpload
                    :size='32'
                    stroke='1'
                />
            </TablerIconButton>
            <TablerRefreshButton
                :loading='loading'
                @click='refresh'
            />
        </template>
        <template #default>
            <div class='d-flex flex-column'>
                <TablerPillGroup
                    v-model='tab'
                    class='pt-2'
                    :options='[
                        { value: "active", label: `Active (${active.length})` },
                        { value: "templates", label: `Templates (${templates.length})` },
                    ]'
                />
                <input
                    v-model='filter'
                    class='form-control mt-2 mb-3'
                    type='search'
                    :placeholder='tab === "active" ? "Filter checklists" : "Filter templates"'
                    :aria-label='tab === "active" ? "Filter checklists" : "Filter templates"'
                >
                <TablerLoading
                    v-if='initial'
                    desc='Loading checklists'
                />
                <TablerAlert
                    v-if='error'
                    :err='error'
                />
                <TablerPillGroup
                    v-if='!initial && tab === "active" && active.length'
                    v-model='scope'
                    class='mb-3'
                    :options='scopeOptions'
                />
                <template v-if='!initial && tab === "active"'>
                    <TablerNone
                        v-if='!shownActive.length'
                        label='Checklists'
                        :create='false'
                    />
                    <div
                        v-else
                        class='d-flex flex-column gap-3'
                    >
                        <StandardItem
                            v-for='c in shownActive'
                            :key='c.uid'
                            class='d-flex flex-row gap-3 position-relative'
                            @click='open(c.uid)'
                        >
                            <div class='flex-grow-1 d-flex flex-column gap-2 py-2 ps-2 pe-2'>
                                <span
                                    class='fw-semibold text-break'
                                    v-text='c.name'
                                />
                                <ProgressBar
                                    v-if='progress[c.uid]'
                                    :done='progress[c.uid].done'
                                    :total='progress[c.uid].total'
                                />
                                <div class='d-flex flex-wrap align-items-center gap-2'>
                                    <span
                                        v-if='progress[c.uid] && progress[c.uid].total > 0 && progress[c.uid].done === progress[c.uid].total'
                                        class='badge bg-green-lt'
                                    >Complete</span>
                                    <span
                                        v-else-if='progress[c.uid] && progress[c.uid].overdue'
                                        class='badge bg-red-lt'
                                    >{{ progress[c.uid].overdue }} overdue</span>
                                    <MissionBadge
                                        v-for='mission in missionsOf(c)'
                                        :key='mission'
                                        :name='mission'
                                        :guid='guidOf(mission)'
                                        :relay='relay'
                                    />
                                    <EventBadge
                                        v-for='event in eventsFor(c.uid)'
                                        :id='event.id'
                                        :key='event.id'
                                        :name='event.name'
                                    />
                                    <span
                                        v-if='eventsLoaded && !eventsFor(c.uid).length'
                                        class='badge bg-secondary-lt'
                                        title='No Event of the Event Board has this checklist. Link it from its menu (Event Board)'
                                    >Not on an Event</span>
                                </div>
                                <div class='text-secondary small d-flex flex-wrap align-items-center gap-2'>
                                    <span v-text='c.templateName' />
                                    <span class='text-white-50'>•</span>
                                    <span v-text='when(c.startTime)' />
                                    <span class='text-white-50'>•</span>
                                    <span v-text='c.creatorCallsign' />
                                </div>
                            </div>
                        </StandardItem>
                    </div>
                </template>
                <template v-else-if='!initial'>
                    <TablerNone
                        v-if='!shownTemplates.length'
                        label='Templates'
                        :create='false'
                    />
                    <div
                        v-else
                        class='d-flex flex-column gap-3'
                    >
                        <StandardItem
                            v-for='t in shownTemplates'
                            :key='t.uid'
                            class='d-flex flex-row gap-3 position-relative'
                        >
                            <div class='flex-grow-1 d-flex flex-column gap-1 py-2 ps-2'>
                                <span
                                    class='fw-semibold text-break'
                                    v-text='t.name'
                                />
                                <span
                                    v-if='t.description'
                                    class='small text-secondary text-break'
                                    v-text='t.description'
                                />
                                <div class='text-secondary small'>
                                    {{ t.creator }}<template v-if='when(t.created)'>
                                        • {{ when(t.created) }}
                                    </template>
                                </div>
                                <div
                                    class='text-secondary small text-break'
                                    :title='t.channels ? "The channels that can see this template" : "The TAK Server does not say which channels a template is in, and this one was not made here"'
                                >
                                    <template v-if='t.channels'>
                                        Channels: {{ t.channels.join(", ") }}
                                    </template>
                                    <template v-else>
                                        Channels: not known
                                    </template>
                                </div>
                            </div>
                            <div class='d-flex align-items-center gap-2 pe-2'>
                                <button
                                    class='btn btn-primary btn-sm'
                                    @click='startFor(t.uid)'
                                >
                                    Start
                                </button>
                                <TablerIconButton
                                    title='Edit Template'
                                    @click='editTemplate(t.uid)'
                                >
                                    <IconPencil
                                        :size='18'
                                        stroke='1'
                                    />
                                </TablerIconButton>
                                <TablerDelete
                                    displaytype='icon'
                                    :size='18'
                                    label='Delete Template'
                                    @delete='removeTemplate(t.uid)'
                                />
                            </div>
                        </StandardItem>
                    </div>
                </template>
            </div>
        </template>
    </MenuTemplate>
    <StartDialog
        v-if='starting !== undefined'
        :relay='relay'
        :templates='templates'
        :selected='starting'
        :missions='missions'
        :channels='channels'
        :callsign='callsign'
        :events='eventsLoaded ? events : undefined'
        @close='starting = undefined'
        @started='started'
    />
    <TemplateEditorDialog
        v-if='editing !== undefined'
        :api='api'
        :relay='relay'
        :uid='editing'
        @close='editing = undefined'
        @saved='templateSaved'
    />
    <UploadDialog
        v-if='uploading'
        :relay='relay'
        :channels='channels'
        @close='uploading = false'
        @created='uploaded'
    />
</template>
<script setup lang='ts'>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { TablerAlert, TablerDelete, TablerIconButton, TablerLoading, TablerNone, TablerPillGroup, TablerRefreshButton } from '@tak-ps/vue-tabler';
import { IconFilePlus, IconPencil, IconPlayerPlay, IconUpload } from '@tabler/icons-vue';
import MenuTemplate from '../../../src/components/CloudTAK/util/MenuTemplate.vue';
import StandardItem from '../../../src/components/CloudTAK/util/StandardItem.vue';
import EventBadge from './EventBadge.vue';
import MissionBadge from './MissionBadge.vue';
import ProgressBar from './ProgressBar.vue';
import StartDialog from './StartDialog.vue';
import TemplateEditorDialog from './TemplateEditorDialog.vue';
import UploadDialog from './UploadDialog.vue';
import { EDIT_TEMPLATE_ROUTE, NEW_TEMPLATE_ROUTE, PUSH_DELAY_MS, TOOL, VIEW_ROUTE } from './constants.ts';
import { isDesktop } from './desktop.ts';
import { when } from './model.ts';
import type ExCheckRelay from './relay.ts';
import { eventsOf } from './eventLinks.ts';
import type { ChecklistDetails, ChecklistProgress, DataSyncChoice, EventChoice, TemplateListItem } from './types.ts';

const props = defineProps<{ api: PluginAPI; relay: ExCheckRelay }>();

const route = useRoute();
const router = useRouter();

const tab = ref<'active' | 'templates'>(route.query.tab === 'templates' ? 'templates' : 'active');
const filter = ref('');
const loading = ref(false);
const error = ref<Error | undefined>();
const active = ref<ChecklistDetails[]>([]);
const templates = ref<TemplateListItem[]>([]);
const progress = ref<Record<string, ChecklistProgress>>({});
const missions = ref<DataSyncChoice[]>([]);
const callsign = ref('CloudTAK User');
/** The channels the user is subscribed to and can write to, which a checklist can be started in */
const channels = ref<string[]>([]);
/** The UID of the template to start with, an empty string to choose, undefined when the dialog is closed */
const starting = ref<string | undefined>();
/** The Events that are going on, for the Event of each checklist and the choice when starting one. Not known until they are read */
const events = ref<EventChoice[]>([]);
const eventsLoaded = ref(false);
const eventsFor = (uid: string): EventChoice[] => eventsOf(events.value, uid);
const uploading = ref(false);

const PROGRESS_CONCURRENCY = 4;
let generation = 0;
let unsubscribe: (() => void) | undefined;
let pushed: ReturnType<typeof setTimeout> | undefined;
const changedUids = new Set<string>();

function matchesText(value: Array<string | undefined>): boolean {
    const text = filter.value.trim().toLowerCase();
    return !text || value.some(v => (v || '').toLowerCase().includes(text));
}

/** Nothing has been read yet */
const initial = computed(() => loading.value && !active.value.length && !templates.value.length);

/** Which checklists the list is of: all of them, the ones with something overdue, or the ones that are on no Event */
const scope = ref<'all' | 'overdue' | 'unlinked'>('all');
/** Set once the progress of the checklists has been read, so that the list is put in order once and does not move while it is read */
const progressReady = ref(false);
const overdueOf = (uid: string): number => progress.value[uid]?.overdue ?? 0;
const isUnlinked = (uid: string): boolean => eventsLoaded.value && eventsFor(uid).length === 0;
const scopeOptions = computed(() => [
    { value: 'all', label: `All ${active.value.length}` },
    { value: 'overdue', label: `Overdue ${active.value.filter(c => overdueOf(c.uid) > 0).length}` },
    ...(eventsLoaded.value ? [{ value: 'unlinked', label: `Not on an Event ${active.value.filter(c => isUnlinked(c.uid)).length}` }] : []),
]);
const shownActive = computed(() => {
    const list = active.value.filter((c) => {
        if (!matchesText([c.name, c.description, c.templateName, c.creatorCallsign, ...c.missions])) return false;
        if (scope.value === 'overdue') return overdueOf(c.uid) > 0;
        if (scope.value === 'unlinked') return isUnlinked(c.uid);
        return true;
    });
    // The checklists with the most overdue tasks first. The rest stay in the order the TAK Server gave them
    return progressReady.value ? list.map((c, i) => ({ c, i })).sort((a, b) => overdueOf(b.c.uid) - overdueOf(a.c.uid) || a.i - b.i).map(x => x.c) : list;
});
const shownTemplates = computed(() => templates.value.filter(t => matchesText([t.name, t.description, t.creator])));

/** Progress of each checklist, a few at a time. A checklist that cannot be read just has no bar */
async function loadProgress(list: ChecklistDetails[], gen: number): Promise<void> {
    const queue = [...list];
    const worker = async () => {
        for (let next = queue.shift(); next; next = queue.shift()) {
            try {
                const result = await props.relay.progress(next.uid);
                if (gen === generation) progress.value = { ...progress.value, [next.uid]: result };
            } catch {
                // No bar for this one
            }
        }
    };
    await Promise.all(Array.from({ length: Math.min(PROGRESS_CONCURRENCY, queue.length) }, worker));
}

/** The Events of the page. When they cannot be read, none is shown or offered and the list of checklists is as it was */
async function loadEvents(gen: number): Promise<void> {
    try {
        const list = await props.relay.events();
        if (gen !== generation) return;
        events.value = list;
        eventsLoaded.value = true;
    } catch {
        eventsLoaded.value = false;
    }
}
async function refresh(): Promise<void> {
    const gen = ++generation;
    loading.value = true;
    error.value = undefined;
    try {
        const [list, tpl] = await Promise.all([props.relay.active(), props.relay.templates()]);
        if (gen !== generation) return;
        active.value = list;
        templates.value = tpl;
        loading.value = false;
        // Not waited for: a list of checklists is useful without the Events, which are read after it
        void loadEvents(gen);
        await loadProgress(list, gen);
        if (gen === generation) progressReady.value = true;
    } catch (err) {
        if (gen !== generation) return;
        error.value = err instanceof Error ? err : new Error(String(err));
    } finally {
        if (gen === generation) loading.value = false;
    }
}

/**
 * The TAK Server said some checklists changed. After a short wait, the progress of those on the page is read again,
 * or the whole list when one is not on the page, which is a checklist that was started or stopped
 */
function changed(uid: string): void {
    changedUids.add(uid);
    if (pushed) clearTimeout(pushed);
    pushed = setTimeout(async () => {
        pushed = undefined;
        const uids = [...changedUids];
        changedUids.clear();
        if (loading.value) return;
        const known = uids.every(u => active.value.some(c => c.uid === u));
        if (!known) {
            await refresh();
        } else {
            await loadProgress(active.value.filter(c => uids.includes(c.uid)), generation);
        }
    }, PUSH_DELAY_MS);
}

function open(uid: string): void {
    void router.push({ name: VIEW_ROUTE, params: { uid } });
}

/** The GUID of a Data Sync the user is subscribed to, by its name */
function guidOf(name: string): string | undefined {
    return missions.value.find(mission => mission.name === name)?.guid;
}

/** The Data Syncs of a checklist as the checklist says now, once it is read: the list of active checklists can be behind */
function missionsOf(c: ChecklistDetails): string[] {
    return progress.value[c.uid]?.missions ?? c.missions;
}

/** The template being edited in the large dialog of a desktop, by UID, and empty for a new one. Undefined when the dialog is closed */
const editing = ref<string | undefined>();

/** A desktop edits a template in a large dialog with a grid for the tasks, and a phone in the page of the editor */
function newTemplate(): void {
    if (isDesktop()) editing.value = '';
    else void router.push({ name: NEW_TEMPLATE_ROUTE });
}

function editTemplate(uid: string): void {
    if (isDesktop()) editing.value = uid;
    else void router.push({ name: EDIT_TEMPLATE_ROUTE, params: { uid } });
}

async function templateSaved(): Promise<void> {
    editing.value = undefined;
    tab.value = 'templates';
    await refresh();
}

function startFor(uid: string): void {
    starting.value = uid;
}

function started(uid: string): void {
    starting.value = undefined;
    open(uid);
}

async function uploaded(): Promise<void> {
    uploading.value = false;
    tab.value = 'templates';
    await refresh();
}

async function removeTemplate(uid: string): Promise<void> {
    error.value = undefined;
    try {
        await props.relay.deleteTemplate(uid);
        templates.value = templates.value.filter(t => t.uid !== uid);
    } catch (err) {
        error.value = err instanceof Error ? err : new Error(String(err));
    }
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

    await refresh();
});

onBeforeUnmount(() => {
    generation++;
    unsubscribe?.();
    if (pushed) clearTimeout(pushed);
});
</script>
