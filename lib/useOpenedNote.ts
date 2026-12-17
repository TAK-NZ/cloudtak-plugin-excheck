import { onBeforeUnmount, ref } from 'vue';
/**
 * What a link to a page of the app says when a map tab that was already open took the page, as the person has nothing else to see
 * that it worked: the tab cannot be brought to the front. It goes after a few seconds
 */
export function useOpenedNote() {
    const note = ref('');
    let timer: ReturnType<typeof setTimeout> | undefined;
    onBeforeUnmount(() => clearTimeout(timer));
    async function track(opening: Promise<'here' | 'reused' | 'opened'>): Promise<void> {
        const where = await opening;
        clearTimeout(timer);
        note.value = where === 'reused' ? 'Opened in your map tab' : '';
        if (note.value) timer = setTimeout(() => { note.value = ''; }, 8000);
    }
    return { note, track };
}
