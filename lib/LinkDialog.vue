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
                Data Sync
            </div>
        </div>
        <div class='modal-body text-body'>
            <TablerAlert
                v-if='error'
                :err='error'
            />
            <div
                v-if='current.length'
                class='mb-3'
            >
                <div class='small text-secondary mb-1'>
                    Linked to
                </div>
                <div
                    v-for='name in current'
                    :key='name'
                    class='d-flex align-items-center gap-2'
                >
                    <span class='badge bg-blue-lt d-inline-flex align-items-center gap-1'>
                        <IconCloudPin
                            :size='14'
                            stroke='1.5'
                        />{{ name }}
                    </span>
                    <button
                        class='btn btn-sm btn-outline-secondary'
                        :disabled='busy'
                        @click='unlink(name)'
                    >
                        Unlink
                    </button>
                </div>
            </div>
            <div class='row g-2'>
                <div class='col-12'>
                    <label
                        class='form-label'
                        for='excheck-link-sync'
                    >Link to</label>
                    <select
                        id='excheck-link-sync'
                        v-model='mission'
                        class='form-select'
                    >
                        <option value=''>
                            Choose a Data Sync
                        </option>
                        <option
                            v-for='m in missions'
                            :key='m.guid'
                            :value='m.name'
                        >
                            {{ m.name }}
                        </option>
                    </select>
                </div>
                <div class='col-12'>
                    <TablerInput
                        v-model='password'
                        type='password'
                        autocomplete='new-password'
                        label='Password of the Data Sync, if it has one'
                    />
                </div>
                <div class='col-12 small text-secondary'>
                    A checklist is linked to one Data Sync at a time. Linking it to another moves it there. The Data Sync lists
                    the checklist and its subscribers are told when a task changes.
                </div>
            </div>
            <div class='d-flex mt-3'>
                <button
                    class='btn btn-secondary'
                    @click='emit("close")'
                >
                    Close
                </button>
                <button
                    class='btn btn-primary ms-auto'
                    :disabled='busy || !mission'
                    @click='link'
                >
                    {{ busy ? 'Linking' : 'Link' }}
                </button>
            </div>
        </div>
    </TablerModal>
</template>
<script setup lang='ts'>
import { ref } from 'vue';
import { TablerAlert, TablerInput, TablerModal } from '@tak-ps/vue-tabler';
import { IconCloudPin } from '@tabler/icons-vue';
import type ExCheckRelay from './relay.ts';
import type { DataSyncChoice } from './types.ts';

const props = defineProps<{
    relay: ExCheckRelay;
    checklist: string;
    current: string[];
    missions: DataSyncChoice[];
}>();
const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'changed'): void;
}>();

const mission = ref('');
const password = ref('');
const busy = ref(false);
const error = ref<Error | undefined>();

async function run(task: () => Promise<void>): Promise<void> {
    busy.value = true;
    error.value = undefined;
    try {
        await task();
        emit('changed');
    } catch (err) {
        error.value = err instanceof Error ? err : new Error(String(err));
    } finally {
        busy.value = false;
    }
}

async function link(): Promise<void> {
    if (!mission.value) return;
    await run(() => props.relay.link(props.checklist, mission.value, password.value || undefined));
}

async function unlink(name: string): Promise<void> {
    await run(() => props.relay.unlink(props.checklist, name));
}
</script>
