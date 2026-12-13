import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Router } from 'vue-router';
import { openChecklist, openInApp } from '../lib/openChecklist.ts';
import { VIEW_ROUTE } from '../lib/constants.ts';
const UID = '8d2f4c1e-7b0a-4f0e-9a52-0b1c4f6a1111';
afterEach(() => {
    vi.restoreAllMocks();
});
describe('opening a checklist', () => {
    it('goes to its page in the app', () => {
        const router = { hasRoute: vi.fn(() => true), push: vi.fn() };
        const open = vi.spyOn(window, 'open').mockImplementation(() => null);
        openChecklist(router as unknown as Router, UID);
        expect(router.hasRoute).toHaveBeenCalledWith(VIEW_ROUTE);
        expect(router.push).toHaveBeenCalledWith({ name: VIEW_ROUTE, params: { uid: UID } });
        expect(open).not.toHaveBeenCalled();
    });
    it('opens it in the app, in a new tab, where the page has no such route (the Event Board page)', () => {
        const router = { hasRoute: vi.fn(() => false), push: vi.fn() };
        const open = vi.spyOn(window, 'open').mockImplementation(() => null);
        openChecklist(router as unknown as Router, UID);
        expect(router.push).not.toHaveBeenCalled();
        expect(open).toHaveBeenCalledWith(`/menu/excheck/${UID}`, '_blank', 'noopener');
    });
});
describe('opening a page of the app', () => {
    it('goes to it when the page the user is on knows it', () => {
        const router = { resolve: vi.fn(() => ({ matched: [{}] })), push: vi.fn() };
        const open = vi.spyOn(window, 'open').mockImplementation(() => null);
        openInApp(router as unknown as Router, '/event/e1');
        expect(router.push).toHaveBeenCalledWith('/event/e1');
        expect(open).not.toHaveBeenCalled();
    });
    it('opens it in the app, in a new tab, from the Event Board page, which knows no such page', () => {
        const router = { resolve: vi.fn(() => ({ matched: [] })), push: vi.fn() };
        const open = vi.spyOn(window, 'open').mockImplementation(() => null);
        openInApp(router as unknown as Router, '/menu/missions/g1');
        expect(router.push).not.toHaveBeenCalled();
        expect(open).toHaveBeenCalledWith('/menu/missions/g1', '_blank', 'noopener');
    });
});
