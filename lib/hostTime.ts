import type { PluginAPI } from '@tak-ps/cloudtak';
/** How the app shows a time: see `PluginAPI.time` in the app */
export type HostTimeFormat = 'full' | 'short' | 'date' | 'day' | 'time' | 'relative' | 'iso';
type HostTime = { format?: (input: string | number | Date, format?: HostTimeFormat) => string };
let host: HostTime | undefined;
/**
 * Called when the plugin starts. The app shows times in the time zone and on the clock of the user's settings, and
 * offers that to plugins as `api.time`. A CloudTAK without it has no `time`, and the plugin shows times its own way
 */
export function useHostTime(api: PluginAPI): void {
    host = (api as unknown as { time?: HostTime }).time;
}
/** A time as the app shows it, or undefined when the app has no formatter, which the caller answers with its own */
export function hostTime(input: string | number | Date, format: HostTimeFormat): string | undefined {
    return typeof host?.format === 'function' ? host.format(input, format) : undefined;
}
