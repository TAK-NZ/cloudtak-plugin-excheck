import type ExCheckRelay from './relay.ts';
import { RelayError } from './relay.ts';
import type { ChecklistProgress } from './types.ts';

type Entry = { at: number; value: ChecklistProgress | undefined };

/**
 * The progress of checklists for the cards of the Event Board, where every card asks for its own checklists. An answer is
 * kept for a few seconds so that a board that is drawn again does not ask again, a checklist is asked for once at a time and
 * only a few at once. A change announced by the TAK Server drops what is kept for that checklist and tells whoever shows it
 */
export default class ProgressStore {
    private relay: ExCheckRelay;
    private ttl: number;
    private limit: number;
    private kept = new Map<string, Entry>();
    private asking = new Map<string, Promise<ChecklistProgress | undefined>>();
    private waiting: Array<() => void> = [];
    private running = 0;
    private listeners = new Set<(uid: string) => void>();

    constructor(relay: ExCheckRelay, ttl = 15000, limit = 4) {
        this.relay = relay;
        this.ttl = ttl;
        this.limit = limit;
    }

    /** The progress of a checklist, undefined when it does not exist (any more) or cannot be read */
    get(uid: string): Promise<ChecklistProgress | undefined> {
        const kept = this.kept.get(uid);
        if (kept && Date.now() - kept.at < this.ttl) return Promise.resolve(kept.value);

        const asking = this.asking.get(uid);
        if (asking) return asking;

        const asked = this.ask(uid).finally(() => this.asking.delete(uid));
        this.asking.set(uid, asked);
        return asked;
    }

    /** Forget what is kept for a checklist, and tell the listeners to ask again */
    invalidate(uid: string): void {
        this.kept.delete(uid);
        for (const listener of [...this.listeners]) listener(uid);
    }

    onChange(listener: (uid: string) => void): () => void {
        this.listeners.add(listener);
        return () => { this.listeners.delete(listener); };
    }

    private async ask(uid: string): Promise<ChecklistProgress | undefined> {
        await this.slot();
        try {
            const value = await this.relay.progress(uid);
            this.kept.set(uid, { at: Date.now(), value });
            return value;
        } catch (err) {
            // A checklist that was stopped is not asked for again for a while, and one that cannot be read is asked again soon
            const stopped = err instanceof RelayError && err.status === 404;
            this.kept.set(uid, { at: Date.now() - (stopped ? 0 : this.ttl - Math.min(this.ttl, 3000)), value: undefined });
            return undefined;
        } finally {
            this.release();
        }
    }

    private slot(): Promise<void> {
        if (this.running < this.limit) {
            this.running++;
            return Promise.resolve();
        }
        return new Promise((resolve) => this.waiting.push(() => { this.running++; resolve(); }));
    }

    private release(): void {
        this.running--;
        this.waiting.shift()?.();
    }
}
