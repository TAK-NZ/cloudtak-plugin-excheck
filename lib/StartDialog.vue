<template>
    <TablerModal size='lg'>
        <div class='modal-status bg-blue' />
        <button
            type='button'
            class='btn-close'
            aria-label='Close'
            @click='emit("close")'
        />
        <div class='modal-header text-body'>
            <div class='modal-title'>
                Start checklist
            </div>
        </div>
        <div class='modal-body text-body'>
            <TablerAlert
                v-if='error'
                :err='error'
            />
            <div class='row g-2'>
                <div class='col-12'>
                    <label
                        class='form-label'
                        for='excheck-start-template'
                    >Template</label>
                    <select
                        id='excheck-start-template'
                        v-model='template'
                        class='form-select'
                    >
                        <option
                            v-for='t in templates'
                            :key='t.uid'
                            :value='t.uid'
                        >
                            {{ t.name }}
                        </option>
                    </select>
                </div>
                <div class='col-12'>
                    <TablerInput
                        v-model='name'
                        label='Name'
                        :required='true'
                        @keyup.enter='start'
                    />
                </div>
                <div class='col-12'>
                    <TablerInput
                        v-model='description'
                        label='Description'
                    />
                </div>
                <div class='col-12'>
                    <label
                        class='form-label'
                        for='excheck-start-sync'
                    >Data Sync</label>
                    <select
                        id='excheck-start-sync'
                        v-model='mission'
                        class='form-select'
                    >
                        <option value=''>
                            None
                        </option>
                        <option
                            v-for='m in missions'
                            :key='m.guid'
                            :value='m.name'
                        >
                            {{ m.name }}
                        </option>
                    </select>
                    <div class='small text-secondary mt-1'>
                        A Data Sync lists the checklist and tells its subscribers when a task changes.
                    </div>
                </div>
                <div
                    v-if='events'
                    class='col-12'
                >
                    <label
                        class='form-label'
                        for='excheck-start-event'
                    >Event</label>
                    <select
                        id='excheck-start-event'
                        v-model='eventId'
                        class='form-select'
                    >
                        <option value=''>
                            None
                        </option>
                        <option
                            v-for='e in events'
                            :key='e.id'
                            :value='e.id'
                        >
                            {{ e.name }}
                        </option>
                    </select>
                    <div class='small text-secondary mt-1'>
                        The Event shows the progress of the checklist on its card on the Event Board.
                    </div>
                </div>
                <div class='col-12'>
                    <label class='form-label'>Channels</label>
                    <ChannelSelect
                        :model-value='chosen'
                        :options='channels'
                        :disabled='busy'
                        @update:model-value='pick'
                    />
                    <div class='small text-secondary mt-1'>
                        Only people in the channels you tick can see this checklist, in CloudTAK, ATAK and WinTAK.
                        <template v-if='fromTemplate'>
                            The channels of the template are ticked to begin with.
                        </template>
                    </div>
                    <div
                        v-if='leftOut.length'
                        class='small text-secondary mt-1'
                    >
                        The template is also in {{ leftOut.join(", ") }}, which you cannot write to, so the checklist is not.
                    </div>
                    <div
                        v-if='chosen.length > 1'
                        class='small text-secondary mt-1'
                    >
                        With more than one channel, people who are only in one of them may not see a task that someone in another one ticked.
                    </div>
                </div>
                <div class='col-12 small text-secondary'>
                    Starts now as {{ callsign }}.
                </div>
            </div>
            <div class='d-flex mt-3'>
                <button
                    class='btn btn-secondary'
                    @click='emit("close")'
                >
                    Cancel
                </button>
                <button
                    v-if='startedUid'
                    class='btn btn-primary ms-auto'
                    @click='emit("started", startedUid)'
                >
                    Open the checklist
                </button>
                <button
                    v-else
                    class='btn btn-primary ms-auto'
                    :disabled='busy || !template || !name.trim() || !chosen.length'
                    @click='start'
                >
                    {{ busy ? 'Starting' : 'Start checklist' }}
                </button>
            </div>
        </div>
    </TablerModal>
</template>
<script setup lang='ts'>
import { computed, ref, watch } from 'vue';
import { TablerAlert, TablerInput, TablerModal } from '@tak-ps/vue-tabler';
import type { DataSyncChoice, EventChoice, TemplateListItem } from './types.ts';
import ChannelSelect from './ChannelSelect.vue';
import type ExCheckRelay from './relay.ts';

const props = defineProps<{
    relay: ExCheckRelay;
    templates: TemplateListItem[];
    /** The template to start with */
    selected?: string;
    missions: DataSyncChoice[];
    /** The channels the user can choose from: the ones the user is subscribed to and can write to */
    channels: string[];
    /** The channels chosen to begin with, those of them that the user can choose from */
    initialChannels?: string[];
    /** Name of a Data Sync to start in */
    initialMission?: string;
    /** The Events that the checklist can be linked to. Without it the dialog does not offer an Event */
    events?: EventChoice[];
    /** The Event to link to, to begin with */
    initialEvent?: string;
    callsign: string;
}>();
const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'started', uid: string): void;
}>();

const template = ref(props.selected || props.templates[0]?.uid || '');
const name = ref('');
const description = ref('');
const mission = ref(props.initialMission || '');
const eventId = ref(props.events?.some(e => e.id === props.initialEvent) ? props.initialEvent ?? '' : '');
/** The checklist once it is started, when it could not be linked to everything that was asked for */
const startedUid = ref('');
/** The channels the template was stored in, those of them that the user can choose from. None when that is not known */
function channelsOfTemplate(uid: string): string[] {
    return (props.templates.find(t => t.uid === uid)?.channels ?? []).filter(c => props.channels.includes(c));
}
const given = (props.initialChannels ?? []).filter(c => props.channels.includes(c));
const chosen = ref<string[]>(given.length ? given : channelsOfTemplate(template.value));
/** Whether the channels were ticked by the user, whose choice is not changed when the template is */
const picked = ref(false);
/** Whether the ticks are those of the template, which the dialog says */
const fromTemplate = computed(() => !picked.value && !given.length && chosen.value.length > 0 && chosen.value.every(c => channelsOfTemplate(template.value).includes(c)));
/** Channels of the template that the user cannot write to */
const leftOut = computed(() => (props.templates.find(t => t.uid === template.value)?.channels ?? []).filter(c => !props.channels.includes(c)));
function pick(next: string[]): void {
    picked.value = true;
    chosen.value = next;
}
const busy = ref(false);
const error = ref<Error | undefined>();

function templateName(uid: string): string {
    return props.templates.find(t => t.uid === uid)?.name || '';
}

// The name follows the template until the user has typed their own
let typed = false;
watch(template, (uid) => {
    if (!typed) name.value = templateName(uid);
    // The channels follow the template until the user has chosen their own, and stay as they are for one that has none known
    const own = channelsOfTemplate(uid);
    if (!picked.value && own.length) chosen.value = own;
}, { immediate: true });
watch(name, (value) => {
    if (value !== templateName(template.value)) typed = true;
});

async function start(): Promise<void> {
    if (busy.value || !template.value || !name.value.trim()) return;
    busy.value = true;
    error.value = undefined;
    try {
        const checklist = await props.relay.start(template.value, {
            name: name.value.trim(),
            description: description.value,
            channels: chosen.value,
        });
        // A checklist that is started but cannot be linked is still started: the dialog says what failed and offers to open it
        const failed: string[] = [];
        if (mission.value) {
            try {
                await props.relay.link(checklist.details.uid, mission.value);
            } catch (err) {
                failed.push(`the Data Sync ${mission.value} (${err instanceof Error ? err.message : String(err)})`);
            }
        }
        if (eventId.value) {
            const event = props.events?.find(e => e.id === eventId.value);
            try {
                await props.relay.linkEvent(eventId.value, checklist.details.uid, true, event?.name);
            } catch (err) {
                failed.push(`the Event ${event?.name ?? ''} (${err instanceof Error ? err.message : String(err)})`);
            }
        }
        if (failed.length) {
            startedUid.value = checklist.details.uid;
            error.value = new Error(`The checklist was started, but could not be linked to ${failed.join(' and ')}. Open it and link it from its menu`);
            return;
        }
        emit('started', checklist.details.uid);
    } catch (err) {
        error.value = err instanceof Error ? err : new Error(String(err));
    } finally {
        busy.value = false;
    }
}
</script>
