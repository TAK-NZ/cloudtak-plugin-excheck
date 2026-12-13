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
                Upload template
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
                        for='excheck-upload-file'
                    >CSV file</label>
                    <input
                        id='excheck-upload-file'
                        class='form-control'
                        type='file'
                        accept='.csv,text/csv'
                        @change='pick'
                    >
                    <div class='small text-secondary mt-1'>
                        Row 1 holds the column names and row 2 the format of each column, such as
                        <code>type=ShortString|width=300|editable=false</code>. Every row after that is a task.
                        A task row can start with <code>break=true</code> to be a heading. A column named Notes becomes the task's notes.
                    </div>
                </div>
                <div class='col-12'>
                    <TablerInput
                        v-model='name'
                        label='Name'
                        :required='true'
                    />
                </div>
                <div class='col-12'>
                    <TablerInput
                        v-model='description'
                        label='Description'
                    />
                </div>
                <div class='col-12'>
                    <label class='form-label mb-1'>Channels</label>
                    <ChannelSelect
                        v-model='chosen'
                        :options='channels'
                        :disabled='busy'
                    />
                    <div class='small text-secondary mt-1'>
                        Only people in these channels see the template.
                        The TAK Server reads the file in all of your channels first and the template is moved into the chosen ones straight after, so it takes a moment.
                    </div>
                </div>
            </div>
            <div
                v-if='unsafe'
                class='alert alert-warning mt-2 mb-0'
                role='status'
            >
                The name or description has a character that a template in chosen channels cannot have, such as an apostrophe or a semicolon.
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
                    :disabled='busy || !csv || !name.trim() || !chosen.length || unsafe'
                    @click='upload'
                >
                    {{ busy ? 'Uploading' : 'Upload' }}
                </button>
            </div>
        </div>
    </TablerModal>
</template>
<script setup lang='ts'>
import { computed, ref } from 'vue';
import { TablerAlert, TablerInput, TablerModal } from '@tak-ps/vue-tabler';
import ChannelSelect from './ChannelSelect.vue';
import { UPLOAD_SAFE } from './editor.ts';
import type ExCheckRelay from './relay.ts';
const MAX_CSV = 2_000_000;
const props = defineProps<{
    relay: ExCheckRelay;
    /** The channels the user is subscribed to and can write to */
    channels: string[];
}>();
const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'created'): void;
}>();

const csv = ref('');
const name = ref('');
const description = ref('');
const chosen = ref<string[]>([]);
const busy = ref(false);
const error = ref<Error | undefined>();
/** A name or description that the TAK Server's file upload takes, which is how a template in chosen channels is stored */
const unsafe = computed(() => !UPLOAD_SAFE.test(name.value) || !UPLOAD_SAFE.test(description.value));
async function pick(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    csv.value = '';
    error.value = undefined;
    if (!file) return;
    if (file.size > MAX_CSV) {
        error.value = new Error('The file is too large for a template (2 MB at most)');
        return;
    }
    csv.value = await file.text();
    if (!name.value.trim()) name.value = file.name.replace(/\.csv$/i, '');
}

async function upload(): Promise<void> {
    if (busy.value || !csv.value || !name.value.trim()) return;
    busy.value = true;
    error.value = undefined;
    try {
        await props.relay.createTemplateFromCSV(csv.value, name.value.trim(), description.value, chosen.value);
        emit('created');
    } catch (err) {
        error.value = err instanceof Error ? err : new Error(String(err));
    } finally {
        busy.value = false;
    }
}
</script>
