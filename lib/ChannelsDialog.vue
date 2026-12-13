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
                Channels of {{ name }}
            </div>
        </div>
        <div class='modal-body text-body'>
            <TablerAlert
                v-if='error'
                :err='error'
            />
            <TablerLoading
                v-if='loading'
                desc='Loading channels'
            />
            <template v-else>
                <ChannelSelect
                    v-model='selected'
                    :options='options'
                    :read-only='readOnly'
                    :disabled='busy'
                />
                <div
                    v-if='readOnly.length'
                    class='small text-secondary mt-2'
                >
                    The checklist is also in channels you can only read. It stays in them until you untick them, and once you do you cannot add them again.
                </div>
                <div class='small text-secondary mt-2'>
                    Only people in the channels you tick can see this checklist, in CloudTAK, ATAK and WinTAK.
                    Only the person who started the checklist can change them.
                </div>
                <div
                    v-if='selected.length > 1'
                    class='small text-secondary mt-1'
                >
                    With more than one channel, people who are only in one of them may not see a task that someone in another one ticked.
                </div>
            </template>
            <div class='d-flex mt-3'>
                <button
                    class='btn btn-secondary'
                    @click='emit("close")'
                >
                    Cancel
                </button>
                <button
                    class='btn btn-primary ms-auto'
                    :disabled='loading || busy || !selected.length || unchanged'
                    @click='save'
                >
                    {{ busy ? 'Saving' : 'Save channels' }}
                </button>
            </div>
        </div>
    </TablerModal>
</template>
<script setup lang='ts'>
import { computed, onMounted, ref } from 'vue';
import { TablerAlert, TablerLoading, TablerModal } from '@tak-ps/vue-tabler';
import ChannelSelect from './ChannelSelect.vue';
import type ExCheckRelay from './relay.ts';

const props = defineProps<{
    relay: ExCheckRelay;
    checklist: string;
    name: string;
    /** The channels the user can write to and is subscribed to */
    available: string[];
}>();

const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'saved', channels: string[]): void;
}>();

const loading = ref(true);
const busy = ref(false);
const error = ref<Error | undefined>();
const current = ref<string[]>([]);
const selected = ref<string[]>([]);

/** The channels the user can choose from, and the checklist's own, so that one the user has since left can be seen */
const options = computed(() => [...new Set([...props.available, ...current.value])].sort((a, b) => a.localeCompare(b)));

/** Channels of the checklist that the user cannot write to, so cannot choose again once they are taken off */
const readOnly = computed(() => current.value.filter(channel => !props.available.includes(channel)));
const unchanged = computed(() => selected.value.length === current.value.length && selected.value.every(c => current.value.includes(c)));

function asError(err: unknown): Error {
    return err instanceof Error ? err : new Error(String(err));
}

onMounted(async () => {
    try {
        current.value = await props.relay.channels(props.checklist);
        selected.value = [...current.value];
    } catch (err) {
        error.value = asError(err);
    } finally {
        loading.value = false;
    }
});

async function save(): Promise<void> {
    if (busy.value || !selected.value.length) return;
    busy.value = true;
    error.value = undefined;
    try {
        emit('saved', await props.relay.setChannels(props.checklist, selected.value));
    } catch (err) {
        error.value = asError(err);
    } finally {
        busy.value = false;
    }
}
</script>
