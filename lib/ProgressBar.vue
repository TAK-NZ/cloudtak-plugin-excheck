<template>
    <div class='d-flex align-items-center gap-2'>
        <div
            class='progress flex-grow-1'
            style='height: 8px'
            role='progressbar'
            :aria-valuenow='done'
            aria-valuemin='0'
            :aria-valuemax='total'
        >
            <div
                class='progress-bar'
                :class='total > 0 && done === total ? "bg-green" : "bg-blue"'
                :style='`width: ${total > 0 ? Math.round(done / total * 100) : 0}%`'
            />
        </div>
        <span class='small text-nowrap fw-semibold'>{{ done }}/{{ total }}</span>
    </div>
</template>
<script setup lang='ts'>
defineProps<{ done: number; total: number }>();
</script>
