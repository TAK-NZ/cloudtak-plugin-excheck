<template>
    <PropertySection
        label='Checklists'
        :count='count'
    >
        <template #actions>
            <template v-if='event.editable'>
                <TablerIconButton
                    title='Link an existing checklist'
                    :disabled='!tab?.canLink'
                    @click.stop='tab?.openLink()'
                >
                    <IconListSearch
                        :size='20'
                        stroke='1'
                    />
                </TablerIconButton>
                <TablerIconButton
                    title='Start a checklist for this Event'
                    :disabled='!tab?.canStart'
                    @click.stop='tab?.openStart()'
                >
                    <IconPlus
                        :size='20'
                        stroke='1'
                    />
                </TablerIconButton>
            </template>
        </template>
        <EventTab
            ref='tab'
            :api='api'
            :relay='relay'
            :event='event'
            :embedded='true'
            :refresh='refresh'
        />
    </PropertySection>
</template>
<script setup lang='ts'>
import { computed, ref } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { TablerIconButton } from '@tak-ps/vue-tabler';
import { IconListSearch, IconPlus } from '@tabler/icons-vue';
import PropertySection from '../../../src/components/CloudTAK/util/PropertySection.vue';
import EventTab from './EventTab.vue';
import { linkedChecklists } from './eventLinks.ts';
import type ExCheckRelay from './relay.ts';
const props = defineProps<{
    api: PluginAPI;
    relay: ExCheckRelay;
    /** The Event whose Details tab this is in */
    event: { id: string; name: string; active: boolean; metadata: Record<string, unknown>; editable: boolean };
    /** Makes the page read the Event again after a link was changed */
    refresh?: () => void;
}>();
const tab = ref<InstanceType<typeof EventTab> | null>(null);
const count = computed(() => {
    const n = linkedChecklists(props.event.metadata).length;
    return n || undefined;
});
</script>
