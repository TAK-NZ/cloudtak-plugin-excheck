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
                {{ title }}
            </div>
        </div>
        <div class='modal-body text-body'>
            <TablerAlert
                v-if='error'
                :err='error'
            />
            <label
                class='form-label'
                for='excheck-pick-checklist'
            >Checklist</label>
            <select
                id='excheck-pick-checklist'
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
                    v-text='c.name'
                />
            </select>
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
                    @click='emit("pick", checklist)'
                >
                    {{ busy ? 'Linking' : 'Link' }}
                </button>
            </div>
        </div>
    </TablerModal>
</template>
<script setup lang='ts'>
import { ref } from 'vue';
import { TablerAlert, TablerModal } from '@tak-ps/vue-tabler';
import type { ChecklistDetails } from './types.ts';

defineProps<{
    title: string;
    candidates: ChecklistDetails[];
    busy: boolean;
    error?: Error;
}>();

const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'pick', uid: string): void;
}>();

const checklist = ref('');
</script>
