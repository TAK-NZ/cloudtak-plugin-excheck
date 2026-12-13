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
                Event Board
            </div>
        </div>
        <div class='modal-body text-body'>
            <TablerAlert
                v-if='error'
                :err='error'
            />
            <TablerLoading
                v-if='loading'
                desc='Loading Events'
            />
            <template v-else>
                <div class='small text-secondary mb-2'>
                    Tick the Events that {{ name }} belongs to. An Event shows the progress of its checklists on its card and on its Checklists tab.
                </div>
                <input
                    v-model='filter'
                    class='form-control mb-2'
                    type='text'
                    placeholder='Filter Events'
                    aria-label='Filter Events'
                >
                <div
                    v-if='!events.length'
                    class='alert alert-warning mb-0'
                    role='status'
                >
                    There is no Event going on.
                </div>
                <div
                    v-else
                    class='event-list border rounded p-2 overflow-auto'
                    style='max-height: 40vh'
                >
                    <label
                        v-for='event in shown'
                        :key='event.id'
                        class='form-check mb-1 d-block'
                    >
                        <input
                            class='form-check-input'
                            type='checkbox'
                            :checked='linked(event)'
                            :disabled='busy === event.id'
                            @change='toggle(event, $event)'
                        >
                        <span
                            class='form-check-label'
                            v-text='event.name'
                        />
                        <span
                            v-if='gapOf(event).length'
                            class='small text-warning ms-2'
                        >People in {{ gapOf(event).join(", ") }} see this Event but would not see the checklist</span>
                    </label>
                    <div
                        v-if='!shown.length'
                        class='small text-secondary'
                    >
                        No Event matches.
                    </div>
                </div>
            </template>
            <div class='d-flex mt-3'>
                <button
                    class='btn btn-secondary ms-auto'
                    @click='emit("close")'
                >
                    Close
                </button>
            </div>
        </div>
    </TablerModal>
</template>
<script setup lang='ts'>
import { computed, onMounted, ref } from 'vue';
import { TablerAlert, TablerLoading, TablerModal } from '@tak-ps/vue-tabler';
import { channelGap, linkedChecklists } from './eventLinks.ts';
import type ExCheckRelay from './relay.ts';
import type { EventChoice } from './types.ts';
const props = defineProps<{
    relay: ExCheckRelay;
    checklist: string;
    name: string;
}>();
const emit = defineEmits<{
    (e: 'close'): void;
    /** A link was made or taken off */
    (e: 'changed'): void;
}>();
const loading = ref(true);
const events = ref<EventChoice[]>([]);
const filter = ref('');
/** The Event being changed, so that it cannot be ticked twice at once */
const busy = ref('');
const error = ref<Error | undefined>();
const shown = computed(() => {
    const needle = filter.value.trim().toLowerCase();
    return events.value.filter(event => !needle || event.name.toLowerCase().includes(needle));
});
function asError(err: unknown): Error {
    return err instanceof Error ? err : new Error(String(err));
}
/** The channels of the checklist, to compare with those of each Event. Not known until read, and then no warning */
const own = ref<string[] | undefined>();
const gapOf = (event: EventChoice): string[] => channelGap(event.channelNames, own.value);
function linked(event: EventChoice): boolean {
    return linkedChecklists(event.metadata).includes(props.checklist);
}
onMounted(async () => {
    void props.relay.channels(props.checklist).then((list) => { own.value = list; }).catch(() => undefined);
    try {
        events.value = await props.relay.events();
    } catch (err) {
        error.value = asError(err);
    } finally {
        loading.value = false;
    }
});
async function toggle(event: EventChoice, change: Event): Promise<void> {
    const box = change.target as HTMLInputElement;
    if (busy.value) {
        box.checked = linked(event);
        return;
    }
    busy.value = event.id;
    error.value = undefined;
    const on = box.checked;
    try {
        await props.relay.linkEvent(event.id, props.checklist, on, event.name);
        // What the Event has now, so that the box and the next ticks start from it
        event.metadata = await props.relay.eventMetadata(event.id);
        events.value = [...events.value];
        emit('changed');
    } catch (err) {
        error.value = asError(err);
        // The box shows what the Event has, not what was asked for
        box.checked = linked(event);
    } finally {
        busy.value = '';
    }
}
</script>
