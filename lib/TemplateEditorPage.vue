<template>
    <MenuTemplate :name='editing ? "Edit Template" : "New Template"'>
        <template #default>
            <TablerLoading
                v-if='loading'
                desc='Loading template'
            />
            <TablerAlert
                v-else-if='!draft && error'
                :err='error'
            />
            <div
                v-else-if='draft'
                class='d-flex flex-column gap-3 pt-2 pb-3'
            >
                <TablerAlert
                    v-if='error'
                    :err='error'
                />
                <div
                    v-if='shownProblems.length'
                    class='alert alert-warning mb-0'
                    role='alert'
                >
                    <div class='fw-semibold mb-1'>
                        The template cannot be saved yet
                    </div>
                    <ul class='mb-0 ps-3'>
                        <li
                            v-for='p in shownProblems'
                            :key='p'
                            v-text='p'
                        />
                    </ul>
                </div>

                <div class='card'>
                    <div class='card-body p-2 d-flex flex-column gap-2'>
                        <label class='form-label mb-0 d-block'>
                            Name
                            <input
                                v-model='draft.name'
                                class='form-control'
                                type='text'
                                maxlength='200'
                            >
                        </label>
                        <label class='form-label mb-0 d-block'>
                            Description
                            <input
                                v-model='draft.description'
                                class='form-control'
                                type='text'
                                maxlength='2000'
                            >
                        </label>
                        <div>
                            <label class='form-label mb-1'>Channels</label>
                            <ChannelSelect
                                v-model='chosen'
                                :options='channels'
                                :disabled='busy || savedUid !== ""'
                            />
                            <div class='small text-secondary mt-1'>
                                Only people in these channels see the template.
                                <template v-if='editing && known === undefined'>
                                    The channels of the original are not known (it was made in ATAK or WinTAK, or before CloudTAK kept them), so choose them again.
                                </template>
                                <template v-else-if='editing && left.length'>
                                    The original is also in {{ left.join(", ") }}, which you cannot write to, so the new template is not.
                                </template>
                                <template v-else-if='editing'>
                                    These are the channels of the original.
                                </template>
                            </div>
                        </div>
                    </div>
                </div>

                <div class='card'>
                    <div class='card-header py-2 px-2 d-flex align-items-center'>
                        <div class='fw-semibold flex-grow-1'>
                            Columns
                        </div>
                        <button
                            class='btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1'
                            :disabled='draft.columns.length >= MAX_COLUMNS'
                            @click='draft = addColumn(draft)'
                        >
                            <IconPlus
                                :size='16'
                                stroke='1.5'
                            />Add column
                        </button>
                    </div>
                    <div class='card-body p-2 d-flex flex-column gap-2'>
                        <div class='small text-secondary'>
                            The first column holds the text of each task.
                        </div>
                        <div
                            v-for='(c, i) in draft.columns'
                            :key='c.key'
                            class='column border rounded p-2 d-flex flex-column gap-2'
                        >
                            <div class='d-flex flex-wrap align-items-end gap-2'>
                                <label class='form-label mb-0 flex-grow-1'>
                                    Name
                                    <input
                                        v-model='c.name'
                                        class='form-control'
                                        type='text'
                                        maxlength='200'
                                    >
                                </label>
                                <label class='form-label mb-0 d-block'>
                                    Type
                                    <select
                                        v-model='c.type'
                                        class='form-select'
                                    >
                                        <option
                                            v-for='t in COLUMN_TYPES'
                                            :key='t.value'
                                            :value='t.value'
                                            v-text='t.label'
                                        />
                                    </select>
                                </label>
                                <div class='btn-list flex-nowrap'>
                                    <TablerIconButton
                                        title='Move column left'
                                        :disabled='i <= 1'
                                        @click='draft = moveColumn(draft, i, -1)'
                                    >
                                        <IconArrowUp
                                            :size='18'
                                            stroke='1.5'
                                        />
                                    </TablerIconButton>
                                    <TablerIconButton
                                        title='Move column right'
                                        :disabled='i === 0 || i >= draft.columns.length - 1'
                                        @click='draft = moveColumn(draft, i, 1)'
                                    >
                                        <IconArrowDown
                                            :size='18'
                                            stroke='1.5'
                                        />
                                    </TablerIconButton>
                                    <TablerIconButton
                                        title='Remove column'
                                        :disabled='i === 0'
                                        @click='draft = removeColumn(draft, i)'
                                    >
                                        <IconTrash
                                            :size='18'
                                            stroke='1.5'
                                        />
                                    </TablerIconButton>
                                </div>
                            </div>
                            <label class='form-check mb-0'>
                                <input
                                    v-model='c.editable'
                                    class='form-check-input'
                                    type='checkbox'
                                >
                                <span class='form-check-label'>People can change this while the checklist runs</span>
                            </label>
                            <label
                                v-if='c.type === "List"'
                                class='form-label mb-0 d-block'
                            >
                                Choices, one on each line
                                <textarea
                                    class='form-control'
                                    rows='3'
                                    :value='c.items.join("\n")'
                                    @input='c.items = ($event.target as HTMLTextAreaElement).value.split("\n")'
                                />
                            </label>
                        </div>
                    </div>
                </div>

                <div class='card'>
                    <div class='card-header py-2 px-2 d-flex align-items-center gap-2'>
                        <div class='fw-semibold flex-grow-1'>
                            Tasks and phases
                        </div>
                        <button
                            class='btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1'
                            @click='draft = addRow(draft, true)'
                        >
                            <IconPlus
                                :size='16'
                                stroke='1.5'
                            />Phase
                        </button>
                        <button
                            class='btn btn-sm btn-outline-primary d-inline-flex align-items-center gap-1'
                            @click='draft = addRow(draft, false)'
                        >
                            <IconPlus
                                :size='16'
                                stroke='1.5'
                            />Task
                        </button>
                    </div>
                    <div class='card-body p-2 d-flex flex-column gap-2'>
                        <div class='small text-secondary'>
                            A phase is a heading that groups the tasks after it. Tasks and phases can only be added here: a checklist that is running keeps the tasks it started with.
                        </div>
                        <div
                            v-for='(r, i) in draft.rows'
                            :key='r.key'
                            class='row-item border rounded p-2 d-flex flex-column gap-2'
                            :class='r.heading ? "bg-blue-lt" : ""'
                        >
                            <div class='d-flex align-items-start gap-2'>
                                <div class='flex-grow-1 d-flex flex-column gap-2'>
                                    <template v-if='r.heading'>
                                        <label class='form-label mb-0 d-block'>
                                            Phase
                                            <input
                                                v-model='r.values[0]'
                                                class='form-control'
                                                type='text'
                                                maxlength='5000'
                                            >
                                        </label>
                                    </template>
                                    <template v-else>
                                        <label
                                            v-for='(c, ci) in draft.columns'
                                            :key='c.key'
                                            class='form-label mb-0 d-block'
                                        >
                                            {{ c.name || `Column ${ci + 1}` }}
                                            <textarea
                                                v-if='c.type === "LongString"'
                                                v-model='r.values[ci]'
                                                class='form-control'
                                                rows='2'
                                            />
                                            <select
                                                v-else-if='c.type === "List"'
                                                v-model='r.values[ci]'
                                                class='form-select'
                                            >
                                                <option value=''>
                                                    None
                                                </option>
                                                <option
                                                    v-for='item in choices(c, r.values[ci])'
                                                    :key='item'
                                                    :value='item'
                                                    v-text='item'
                                                />
                                            </select>
                                            <input
                                                v-else
                                                v-model='r.values[ci]'
                                                class='form-control'
                                                type='text'
                                                :inputmode='c.type === "Integer" ? "numeric" : undefined'
                                                :placeholder='c.type === "RelativeTime" ? "Time after the start, like 00:30" : undefined'
                                                maxlength='5000'
                                            >
                                        </label>
                                    </template>
                                </div>
                                <div class='btn-list flex-nowrap'>
                                    <TablerIconButton
                                        :title='r.heading ? "Move phase up" : "Move task up"'
                                        :disabled='i === 0'
                                        @click='draft = moveRow(draft, i, -1)'
                                    >
                                        <IconArrowUp
                                            :size='18'
                                            stroke='1.5'
                                        />
                                    </TablerIconButton>
                                    <TablerIconButton
                                        :title='r.heading ? "Move phase down" : "Move task down"'
                                        :disabled='i >= draft.rows.length - 1'
                                        @click='draft = moveRow(draft, i, 1)'
                                    >
                                        <IconArrowDown
                                            :size='18'
                                            stroke='1.5'
                                        />
                                    </TablerIconButton>
                                    <TablerIconButton
                                        :title='r.heading ? "Delete phase" : "Delete task"'
                                        @click='draft = removeRow(draft, i)'
                                    >
                                        <IconTrash
                                            :size='18'
                                            stroke='1.5'
                                        />
                                    </TablerIconButton>
                                </div>
                            </div>
                            <div class='d-flex gap-2'>
                                <button
                                    class='btn btn-sm btn-link p-0'
                                    @click='draft = addRow(draft, false, i)'
                                >
                                    Insert a task below
                                </button>
                                <button
                                    class='btn btn-sm btn-link p-0'
                                    @click='draft = addRow(draft, true, i)'
                                >
                                    Insert a phase below
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </template>
        <template #footer>
            <div
                v-if='draft'
                class='d-flex flex-wrap align-items-center gap-2 px-2 py-2 border-top'
            >
                <label
                    v-if='editing'
                    class='form-check mb-0 w-100'
                >
                    <input
                        v-model='replaceOriginal'
                        class='form-check-input'
                        type='checkbox'
                        :disabled='busy || savedUid !== ""'
                    >
                    <span class='form-check-label'>Replace the original template</span>
                </label>
                <button
                    class='btn btn-secondary ms-auto'
                    @click='leave'
                >
                    {{ savedUid ? 'Close' : 'Cancel' }}
                </button>
                <button
                    class='btn btn-primary'
                    :disabled='busy || savedUid !== ""'
                    @click='save'
                >
                    {{ busy ? 'Saving' : 'Save template' }}
                </button>
            </div>
        </template>
    </MenuTemplate>
</template>
<script setup lang='ts'>
import { computed, onMounted, ref } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { TablerAlert, TablerIconButton, TablerLoading } from '@tak-ps/vue-tabler';
import { IconArrowDown, IconArrowUp, IconPlus, IconTrash } from '@tabler/icons-vue';
import MenuTemplate from '../../../src/components/CloudTAK/util/MenuTemplate.vue';
import { LIST_ROUTE } from './constants.ts';
import {
    COLUMN_TYPES, MAX_COLUMNS, addColumn, addRow, blankDraft, draftFromTemplate, moveColumn, moveRow, problems,
    removeColumn, removeRow, templateFromDraft,
} from './editor.ts';
import type { Draft, DraftColumn } from './editor.ts';
import ChannelSelect from './ChannelSelect.vue';
import type ExCheckRelay from './relay.ts';
import type { PluginAPI } from '@tak-ps/cloudtak';

const props = defineProps<{ api: PluginAPI; relay: ExCheckRelay }>();

const route = useRoute();
const router = useRouter();

/** The template being edited. Empty for a new one */
const source = computed(() => typeof route.params.uid === 'string' ? route.params.uid : '');
const editing = computed(() => source.value !== '');

const draft = ref<Draft | undefined>();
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

/** The choices of a list column, with a value a task already has that is not among them */
function choices(column: DraftColumn, current: string | undefined): string[] {
    const items = column.items.map(i => i.trim()).filter(Boolean);
    return current && !items.includes(current) ? [...items, current] : items;
}

function asError(err: unknown): Error {
    return err instanceof Error ? err : new Error(String(err));
}

function leave(): void {
    void router.push({ name: LIST_ROUTE, query: { tab: 'templates' } });
}

async function save(): Promise<void> {
    if (!draft.value || busy.value || savedUid.value) return;
    tried.value = true;
    if (problems(draft.value, chosen.value).length) return;

    busy.value = true;
    error.value = undefined;
    try {
        savedUid.value = await props.relay.createTemplate(templateFromDraft(draft.value), chosen.value);
    } catch (err) {
        error.value = asError(err);
        busy.value = false;
        return;
    }

    if (editing.value && replaceOriginal.value) {
        try {
            await props.relay.deleteTemplate(source.value);
        } catch (err) {
            // The new template is saved: say so, and do not save it a second time
            error.value = new Error(`The new template was saved, but the original could not be deleted: ${asError(err).message}`);
            busy.value = false;
            return;
        }
    }

    busy.value = false;
    leave();
}

onMounted(async () => {
    const listing = props.api.packages.channels().then((list) => {
        channels.value = list;
    }).catch(() => {
        // The editor then says the user has no channel to write to
    });
    if (!editing.value) {
        draft.value = blankDraft();
        loading.value = false;
        return;
    }

    try {
        draft.value = draftFromTemplate(await props.relay.template(source.value));
        // The channels of the original to begin with, those of them the user can choose from. A failure to ask leaves them to the user
        known.value = await props.relay.templateChannels(source.value).catch(() => undefined);
        await listing;
        if (known.value) chosen.value = known.value.filter(channel => channels.value.includes(channel));
    } catch (err) {
        error.value = asError(err);
    } finally {
        loading.value = false;
    }
});
</script>
