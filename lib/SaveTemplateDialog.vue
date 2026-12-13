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
                Save as template
            </div>
        </div>
        <div class='modal-body text-body'>
            <TablerAlert
                v-if='error'
                :err='error'
            />
            <div class='row g-2'>
                <div class='col-12'>
                    <TablerInput
                        v-model='name'
                        label='Name'
                        :required='true'
                        @keyup.enter='save'
                    />
                </div>
                <div class='col-12'>
                    <TablerInput
                        v-model='description'
                        label='Description'
                    />
                </div>
                <div class='col-12 small text-secondary'>
                    The template has the columns and tasks of the checklist, without who completed what or any notes.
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
                    :disabled='busy || !name.trim()'
                    @click='save'
                >
                    {{ busy ? 'Saving' : 'Save template' }}
                </button>
            </div>
        </div>
    </TablerModal>
</template>
<script setup lang='ts'>
import { ref } from 'vue';
import { TablerAlert, TablerInput, TablerModal } from '@tak-ps/vue-tabler';
import { toTemplate } from './model.ts';
import type ExCheckRelay from './relay.ts';
import type { Checklist } from './types.ts';

const props = defineProps<{ relay: ExCheckRelay; checklist: Checklist }>();
const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'saved'): void;
}>();

const name = ref(props.checklist.details.templateName || props.checklist.details.name);
const description = ref(props.checklist.details.description);
const busy = ref(false);
const error = ref<Error | undefined>();

async function save(): Promise<void> {
    if (busy.value || !name.value.trim()) return;
    busy.value = true;
    error.value = undefined;
    try {
        await props.relay.createTemplate(toTemplate(props.checklist, name.value.trim(), description.value));
        emit('saved');
    } catch (err) {
        error.value = err instanceof Error ? err : new Error(String(err));
    } finally {
        busy.value = false;
    }
}
</script>
