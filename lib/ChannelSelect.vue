<template>
    <div>
        <div
            v-if='!options.length'
            class='alert alert-warning mb-0'
            role='status'
        >
            You are not subscribed to a channel you can write to.
        </div>
        <div v-else>
            <TablerInput
                v-if='options.length > FILTER_FROM'
                v-model='filter'
                class='mb-2'
                icon='search'
                placeholder='Filter channels...'
            />
            <div
                class='channel-list border rounded p-2 overflow-auto'
                style='max-height: 20vh'
            >
                <label
                    v-for='channel in shown'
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
                <div
                    v-if='!shown.length'
                    class='small text-secondary'
                >
                    No channel matches.
                </div>
            </div>
            <div
                v-if='modelValue.length && shown.length < options.length'
                class='small text-secondary mt-1'
            >
                {{ modelValue.length }} ticked, including any the filter hides.
            </div>
        </div>
    </div>
</template>
<script setup lang='ts'>
import { computed, ref } from 'vue';
import { TablerInput } from '@tak-ps/vue-tabler';
/** A list with more channels than this has a box to filter it by name */
const FILTER_FROM = 8;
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
const filter = ref('');
/** The channels whose name has the text of the filter in it, ignoring case. All of them without a filter */
const shown = computed(() => {
    const text = filter.value.trim().toLowerCase();
    return text ? props.options.filter(channel => channel.toLowerCase().includes(text)) : props.options;
});
function toggle(channel: string): void {
    emit('update:modelValue', props.modelValue.includes(channel)
        ? props.modelValue.filter(c => c !== channel)
        : [...props.modelValue, channel]);
}
</script>
