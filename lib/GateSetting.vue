<template>
    <div>
        <label class='form-label'>Checklists</label>
        <label class='form-check mb-0'>
            <input
                class='form-check-input'
                type='checkbox'
                :checked='on'
                @change='emit("update:modelValue", ($event.target as HTMLInputElement).checked ? { complete: true } : undefined)'
            >
            <span class='form-check-label'>Events move here only when their checklists are complete</span>
        </label>
        <div class='form-hint mt-1'>
            Checked in CloudTAK when an Event is moved here. ATAK, WinTAK and the API do not check it.
        </div>
    </div>
</template>
<script setup lang='ts'>
import { computed } from 'vue';
import { gateOn } from './gate.ts';

const props = defineProps<{
    modelValue?: unknown;
}>();

const emit = defineEmits<{
    (e: 'update:modelValue', value: { complete: true } | undefined): void;
}>();

const on = computed(() => gateOn(props.modelValue));
</script>
