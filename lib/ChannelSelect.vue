<template>
    <div>
        <div
            v-if='!options.length'
            class='alert alert-warning mb-0'
            role='status'
        >
            You are not subscribed to a channel you can write to.
        </div>
        <div
            v-else
            class='channel-list border rounded p-2 overflow-auto'
            style='max-height: 20vh'
        >
            <label
                v-for='channel in options'
                :key='channel'
                class='form-check mb-1 d-block'
            >
                <input
                    class='form-check-input'
                    type='checkbox'
                    :checked='modelValue.includes(channel)'
                    :disabled='disabled'
                    @change='toggle(channel)'
                >
                <span class='form-check-label'>
                    <span
                        class='channel-name'
                        v-text='channel'
                    />
                    <span
                        v-if='readOnly?.includes(channel)'
                        class='badge bg-secondary-lt ms-2'
                        title='You can see this channel but not write to it'
                    >read only</span>
                </span>
            </label>
        </div>
    </div>
</template>
<script setup lang='ts'>
const props = defineProps<{
    /** The channels offered, by name */
    options: string[];
    /** The channels chosen */
    modelValue: string[];
    disabled?: boolean;
    /** Channels in the list that the user can see but not write to, which are marked */
    readOnly?: string[];
}>();

const emit = defineEmits<{
    (e: 'update:modelValue', channels: string[]): void;
}>();

function toggle(channel: string): void {
    emit('update:modelValue', props.modelValue.includes(channel)
        ? props.modelValue.filter(c => c !== channel)
        : [...props.modelValue, channel]);
}
</script>
