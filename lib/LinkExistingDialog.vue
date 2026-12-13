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
                Link a checklist to {{ mission }}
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
                        for='excheck-link-checklist'
                    >Checklist</label>
                    <select
                        id='excheck-link-checklist'
                        v-model='checklist'
                        class='form-select'
                    >
                        <option value=''>
                            Choose a checklist
                        </option>
                        <option
                            v-for='c in candidates'
                            :key='c.uid'
                            :value='c.uid'
                        >
                            {{ c.name }}<template v-if='c.missions.length'>
                                (now in {{ c.missions.join(', ') }})
                            </template>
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
                    A checklist is linked to one Data Sync at a time. A checklist that is in another Data Sync moves here.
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
                    class='btn btn-primary ms-auto'
                    :disabled='busy || !checklist'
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
import type ExCheckRelay from './relay.ts';
import type { ChecklistDetails } from './types.ts';

const props = defineProps<{
    relay: ExCheckRelay;
    /** Name of the Data Sync */
    mission: string;
    /** The checklists that are not in this Data Sync */
    candidates: ChecklistDetails[];
}>();

const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'linked'): void;
}>();

const checklist = ref('');
const password = ref('');
const busy = ref(false);
const error = ref<Error | undefined>();

async function link(): Promise<void> {
    if (busy.value || !checklist.value) return;
    busy.value = true;
    error.value = undefined;
    try {
        await props.relay.link(checklist.value, props.mission, password.value || undefined);
        emit('linked');
    } catch (err) {
        error.value = err instanceof Error ? err : new Error(String(err));
    } finally {
        busy.value = false;
    }
}
</script>
