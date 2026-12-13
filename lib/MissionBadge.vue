<template>
    <button
        v-if='guid'
        type='button'
        class='badge bg-blue-lt border-0 d-inline-flex align-items-center gap-1 cursor-pointer'
        :title='`Open the Data Sync ${name}`'
        @click.stop='open'
    >
        <IconCloudPin
            :size='14'
            stroke='1.5'
        />{{ name }}
    </button>
    <span
        v-else
        class='badge bg-blue-lt d-inline-flex align-items-center gap-1'
        title='You are not subscribed to this Data Sync'
    >
        <IconCloudPin
            :size='14'
            stroke='1.5'
        />{{ name }}
    </span>
</template>
<script setup lang='ts'>
import { useRouter } from 'vue-router';
import { IconCloudPin } from '@tabler/icons-vue';

const props = defineProps<{
    name: string;
    /** The GUID of the Data Sync when the user is subscribed to it, which is what the app can open */
    guid?: string;
}>();

const router = useRouter();

function open(): void {
    void router.push(`/menu/missions/${props.guid}`);
}
</script>
