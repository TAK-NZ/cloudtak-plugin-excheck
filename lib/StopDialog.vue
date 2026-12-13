<template>
    <TablerModal size='lg'>
        <div class='modal-status bg-red' />
        <button
            type='button'
            class='btn-close'
            aria-label='Close'
            @click='emit("close")'
        />
        <div class='modal-header text-body'>
            <div class='modal-title'>
                Stop {{ name }}
            </div>
        </div>
        <div class='modal-body text-body'>
            <TablerAlert
                v-if='error'
                :err='error'
            />
            <p>
                Stopping a checklist deletes it and its tasks for everyone who has it, on ATAK, WinTAK and CloudTAK.
                The TAK Server keeps no archive, so download a record first if you want one.
            </p>
            <p v-text='who' />
            <div class='d-flex gap-2'>
                <button
                    class='btn btn-outline-secondary'
                    @click='emit("download")'
                >
                    <IconDownload
                        :size='18'
                        stroke='1.5'
                        class='me-1'
                    />Download a record (CSV)
                </button>
            </div>
            <div class='d-flex mt-3'>
                <button
                    class='btn btn-secondary'
                    @click='emit("close")'
                >
                    Cancel
                </button>
                <button
                    class='btn btn-danger ms-auto'
                    :disabled='busy'
                    @click='stop'
                >
                    {{ busy ? 'Stopping' : 'Stop and delete' }}
                </button>
            </div>
        </div>
    </TablerModal>
</template>
<script setup lang='ts'>
import { computed, onMounted, ref } from 'vue';
import { TablerAlert, TablerModal } from '@tak-ps/vue-tabler';
import { IconDownload } from '@tabler/icons-vue';
import type ExCheckRelay from './relay.ts';

const props = defineProps<{ relay: ExCheckRelay; checklist: string; name: string }>();
const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'download'): void;
    (e: 'stopped'): void;
}>();

const busy = ref(false);
const error = ref<Error | undefined>();
/** The channels of the checklist, which are the people who can stop it. Left out when they cannot be read */
const channels = ref<string[]>([]);
const who = computed(() => `Anyone in the channels of the checklist can stop it, not only the person who started it${channels.value.length ? `: ${channels.value.join(', ')}` : ''}.`);
onMounted(async () => {
    try {
        channels.value = await props.relay.channels(props.checklist);
    } catch {
        // The sentence is then without the list
    }
});
async function stop(): Promise<void> {
    busy.value = true;
    error.value = undefined;
    try {
        await props.relay.stop(props.checklist);
        emit('stopped');
    } catch (err) {
        error.value = err instanceof Error ? err : new Error(String(err));
    } finally {
        busy.value = false;
    }
}
</script>
