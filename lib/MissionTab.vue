<template>
    <div class='d-flex flex-column gap-3 pt-2 pb-3'>
        <div class='d-flex flex-wrap align-items-center gap-2'>
            <div class='fw-semibold flex-grow-1'>
                Checklists in this Data Sync
            </div>
            <button
                class='btn btn-primary btn-sm'
                :disabled='loading || !templates.length'
                @click='starting = true'
            >
                Start checklist
            </button>
            <button
                class='btn btn-outline-secondary btn-sm'
                :disabled='loading || !candidates.length'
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
                v-if='!linked.length'
                label='Checklists'
                :create='false'
            />
            <div
                v-else
                class='d-flex flex-column gap-3'
            >
                <div
                    v-for='c in linked'
                    :key='c.uid'
                    class='checklist border rounded p-2 d-flex align-items-center gap-2 cursor-pointer'
                    role='button'
                    tabindex='0'
                    @click='open(c.uid)'
                    @keydown.enter.prevent='open(c.uid)'
                >
                    <div class='flex-grow-1 d-flex flex-column gap-2'>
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
                            <span class='small text-secondary'>
                                {{ c.templateName }} • {{ when(c.startTime) }} • {{ c.creatorCallsign }}
                            </span>
                        </div>
                    </div>
                    <IconChevronRight
                        :size='20'
                        stroke='1.5'
                        class='text-secondary flex-shrink-0'
                    />
                </div>
            </div>
        </template>
        <div class='small text-secondary'>
            A checklist is linked to one Data Sync at a time. Linking one that is in another Data Sync moves it here. Anyone in
            the same channels can change a checklist's tasks, whatever their role in this Data Sync.
        </div>
    </div>
    <StartDialog
        v-if='starting'
        :relay='relay'
        :templates='templates'
        :missions='missions'
        :channels='channels'
        :initial-mission='mission.name'
        :callsign='callsign'
        @close='starting = false'
        @started='started'
    />
    <LinkExistingDialog
        v-if='linking'
        :relay='relay'
        :mission='mission.name'
        :candidates='candidates'
        @close='linking = false'
        @linked='linkedNow'
    />
</template>
<script setup lang='ts'>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { TablerAlert, TablerLoading, TablerNone } from '@tak-ps/vue-tabler';
import { IconChevronRight } from '@tabler/icons-vue';
import LinkExistingDialog from './LinkExistingDialog.vue';
import ProgressBar from './ProgressBar.vue';
import StartDialog from './StartDialog.vue';
import { PUSH_DELAY_MS, TOOL, VIEW_ROUTE } from './constants.ts';
import { when } from './model.ts';
import type ExCheckRelay from './relay.ts';
import type { ChecklistDetails, ChecklistProgress, DataSyncChoice, TemplateListItem } from './types.ts';

const props = defineProps<{
    api: PluginAPI;
    relay: ExCheckRelay;
    /** The Data Sync this tab is on */
    mission: { guid: string; name: string; tool?: string };
}>();

const router = useRouter();

const loading = ref(false);
const loaded = ref(false);
const error = ref<Error | undefined>();
const all = ref<ChecklistDetails[]>([]);
const templates = ref<TemplateListItem[]>([]);
const progress = ref<Record<string, ChecklistProgress>>({});
const missions = ref<DataSyncChoice[]>([]);
const callsign = ref('CloudTAK User');
const channels = ref<string[]>([]);
/** The UIDs of the checklists the TAK Server says are linked to this Data Sync */
const linkedUids = ref<string[]>([]);
const starting = ref(false);
const linking = ref(false);

const PROGRESS_CONCURRENCY = 4;
let generation = 0;
let unsubscribe: (() => void) | undefined;
let pushed: ReturnType<typeof setTimeout> | undefined;
const changedUids = new Set<string>();

// The Data Sync itself says which checklists are linked to it. The list of active checklists can be behind on that, so what it says is added
const linked = computed(() => all.value.filter(c => linkedUids.value.includes(c.uid) || c.missions.includes(props.mission.name)));
const candidates = computed(() => all.value.filter(c => !linked.value.includes(c)));

function asError(err: unknown): Error {
    return err instanceof Error ? err : new Error(String(err));
}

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

async function refresh(): Promise<void> {
    const gen = ++generation;
    loading.value = true;
    error.value = undefined;
    try {
        const [list, tpl, sync] = await Promise.all([
            props.relay.active(),
            props.relay.templates(),
            // A Data Sync that cannot be read leaves what the list says
            props.relay.dataSync(props.mission.name).catch(() => undefined),
        ]);
        if (gen !== generation) return;
        linkedUids.value = sync ? sync.checklists : [];
        all.value = list;
        templates.value = tpl;
        loaded.value = true;
        loading.value = false;
        await loadProgress(linked.value, gen);
    } catch (err) {
        if (gen !== generation) return;
        error.value = asError(err);
    } finally {
        if (gen === generation) loading.value = false;
    }
}

/**
 * The TAK Server said some checklists changed. After a short wait, the progress of those in this Data Sync is read
 * again, or the whole list when one is not known, which is a checklist that was started, stopped or moved
 */
function changed(uid: string): void {
    changedUids.add(uid);
    if (pushed) clearTimeout(pushed);
    pushed = setTimeout(async () => {
        pushed = undefined;
        const uids = [...changedUids];
        changedUids.clear();
        if (loading.value) return;
        if (!uids.every(u => linked.value.some(c => c.uid === u))) await refresh();
        else await loadProgress(linked.value.filter(c => uids.includes(c.uid)), generation);
    }, PUSH_DELAY_MS);
}

function open(uid: string): void {
    void router.push({ name: VIEW_ROUTE, params: { uid } });
}

function started(uid: string): void {
    starting.value = false;
    open(uid);
}

async function linkedNow(): Promise<void> {
    linking.value = false;
    await refresh();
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
