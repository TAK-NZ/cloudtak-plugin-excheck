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
                <div
                    v-if='!safe'
                    class='col-12 small text-danger'
                >
                    The name or description has a character that a template in chosen channels cannot have, such as an apostrophe or a semicolon.
                </div>
                <div class='col-12'>
                    <label class='form-label'>Channels</label>
                    <ChannelSelect
                        v-model='chosen'
                        :options='channels'
                        :disabled='busy'
                    />
                    <div class='small text-secondary mt-1'>
                        Only people in these channels see the template. The channels of the checklist are chosen to begin with.
                    </div>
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
                    :disabled='busy || !name.trim() || !chosen.length || !safe'
                    @click='save'
                >
                    {{ busy ? 'Saving' : 'Save template' }}
                </button>
            </div>
        </div>
    </TablerModal>
</template>
<script setup lang='ts'>
import { computed, onMounted, ref } from 'vue';
import { TablerAlert, TablerInput, TablerModal } from '@tak-ps/vue-tabler';
import ChannelSelect from './ChannelSelect.vue';
import { UPLOAD_SAFE } from './editor.ts';
import { toTemplate } from './model.ts';
import type ExCheckRelay from './relay.ts';
import type { Checklist } from './types.ts';

const props = defineProps<{
    relay: ExCheckRelay;
    checklist: Checklist;
    /** The channels the user is subscribed to and can write to */
    channels: string[];
}>();
const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'saved'): void;
}>();

const name = ref(props.checklist.details.templateName || props.checklist.details.name);
const description = ref(props.checklist.details.description);
const busy = ref(false);
const error = ref<Error | undefined>();
const chosen = ref<string[]>([]);

/** A name or description that the TAK Server's file upload takes, which is how a template in chosen channels is stored */
const safe = computed(() => UPLOAD_SAFE.test(name.value) && UPLOAD_SAFE.test(description.value));

// The checklist's own channels to begin with, those of them the user can choose from
onMounted(async () => {
    try {
        const own = await props.relay.channels(props.checklist.details.uid);
        chosen.value = own.filter(channel => props.channels.includes(channel));
    } catch {
        // None are chosen then, and the user chooses
    }
});

async function save(): Promise<void> {
    if (busy.value || !name.value.trim() || !chosen.value.length || !safe.value) return;
    busy.value = true;
    error.value = undefined;
    try {
        await props.relay.createTemplate(toTemplate(props.checklist, name.value.trim(), description.value), chosen.value);
        emit('saved');
    } catch (err) {
        error.value = err instanceof Error ? err : new Error(String(err));
    } finally {
        busy.value = false;
    }
}
</script>
