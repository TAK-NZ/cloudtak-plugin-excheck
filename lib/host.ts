// This is the only module of the plugin that imports CloudTAK app internals, apart from the host components
// (the menu template). The plugin is built into the CloudTAK bundle (AGPL combined work), and these files are the
// app's own source of the server URL, the session token and downloads.
import { downloadBlob, getRuntimeToken, serverUrl } from '../../../src/std.ts';
import type { Host } from './types.ts';

export const host: Host = {
    origin: () => String(serverUrl).replace(/\/+$/, ''),
    token: () => getRuntimeToken(),
    fetch: (input, init) => fetch(input, init),
};

/** Save a blob as a file through the browser's download */
export function saveBlob(blob: Blob, name: string): void {
    downloadBlob(blob, new Response(null), name);
}
