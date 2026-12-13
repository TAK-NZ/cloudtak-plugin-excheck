import { defineComponent } from 'vue';
import type { Component, VNode } from 'vue';
/** What the app gives a part besides its object: a function that makes the page read the object again, when the app has one */
export interface WrapExtras {
    refresh?: () => void;
}
/**
 * A component for the app to draw, with the plugin's own parts inside. The app gives it one object under `prop` (the Data
 * Sync of a tab, or the Event of a tab or of a row on a card), and `render` draws the plugin's component from it. A part that
 * changes the object can ask the page to read it again with `refresh`
 */
export function wrap<T>(name: string, prop: string, render: (value: T, extras: WrapExtras) => VNode): Component {
    return defineComponent({
        name,
        props: {
            [prop]: { type: Object, required: true },
            refresh: { type: Function, required: false, default: undefined },
        },
        setup: (props) => () => render((props as Record<string, unknown>)[prop] as T, { refresh: props.refresh as (() => void) | undefined }),
    });
}
