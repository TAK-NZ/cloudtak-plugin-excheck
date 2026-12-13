import { computed, onMounted, ref } from 'vue';
import type { PluginAPI } from '@tak-ps/cloudtak';
import { blankDraft, draftFromTemplate, problems, templateFromDraft } from './editor.ts';
import type { Draft, DraftColumn } from './editor.ts';
import type ExCheckRelay from './relay.ts';
/**
 * Everything the two editors of a template have in common: loading the template and the channels it was stored in, the draft,
 * what stops it from being saved, and saving it. The phone draws the page and the desktop draws the dialog, so neither can
 * drift from the other in what it saves or refuses
 */
export function useTemplateEditor(api: PluginAPI, relay: ExCheckRelay, source: () => string, done: () => void) {
    const editing = computed(() => source() !== '');
    const draft = ref<Draft | undefined>();
    /** The draft as it was loaded, to tell whether the user has changed anything */
    const original = ref('');
    const loading = ref(true);
    const busy = ref(false);
    const error = ref<Error | undefined>();
    const tried = ref(false);
    const replaceOriginal = ref(true);
    /** The UID of the saved template, once it is saved */
    const savedUid = ref('');
    /** The channels the user is subscribed to and can write to, and the ones chosen for the template */
    const channels = ref<string[]>([]);
    const chosen = ref<string[]>([]);
    /** The channels the template being edited was stored in, undefined when that is not known */
    const known = ref<string[] | undefined>();
    /** Channels of the original that the user cannot choose from, so the new template cannot be in them */
    const left = computed(() => (known.value ?? []).filter(channel => !channels.value.includes(channel)));
    const shownProblems = computed(() => tried.value && draft.value ? problems(draft.value, chosen.value) : []);
    /** Whether the template, or its channels, differ from what was loaded */
    const dirty = computed(() => !!draft.value && !savedUid.value && JSON.stringify([draft.value, chosen.value]) !== original.value);
    function asError(err: unknown): Error {
        return err instanceof Error ? err : new Error(String(err));
    }
    /** The choices of a list column, with a value a task already has that is not among them */
    function choices(column: DraftColumn, current: string | undefined): string[] {
        const items = column.items.map(i => i.trim()).filter(Boolean);
        return current && !items.includes(current) ? [...items, current] : items;
    }
    async function save(): Promise<void> {
        if (!draft.value || busy.value || savedUid.value) return;
        tried.value = true;
        if (problems(draft.value, chosen.value).length) return;
        busy.value = true;
        error.value = undefined;
        try {
            savedUid.value = await relay.createTemplate(templateFromDraft(draft.value), chosen.value);
        } catch (err) {
            error.value = asError(err);
            busy.value = false;
            return;
        }
        if (editing.value && replaceOriginal.value) {
            try {
                await relay.deleteTemplate(source());
            } catch (err) {
                // The new template is saved: say so, and do not save it a second time
                error.value = new Error(`The new template was saved, but the original could not be deleted: ${asError(err).message}`);
                busy.value = false;
                return;
            }
        }
        busy.value = false;
        done();
    }
    onMounted(async () => {
        const listing = api.packages.channels().then((list) => {
            channels.value = list;
        }).catch(() => {
            // The editor then says the user has no channel to write to
        });
        if (!editing.value) {
            draft.value = blankDraft();
            original.value = JSON.stringify([draft.value, chosen.value]);
            loading.value = false;
            return;
        }
        try {
            draft.value = draftFromTemplate(await relay.template(source()));
            // The channels of the original to begin with, those of them the user can choose from. A failure to ask leaves them to the user
            known.value = await relay.templateChannels(source()).catch(() => undefined);
            await listing;
            if (known.value) chosen.value = known.value.filter(channel => channels.value.includes(channel));
            original.value = JSON.stringify([draft.value, chosen.value]);
        } catch (err) {
            error.value = asError(err);
        } finally {
            loading.value = false;
        }
    });
    return { editing, draft, loading, busy, error, tried, replaceOriginal, savedUid, channels, chosen, known, left, shownProblems, dirty, choices, save, asError };
}
