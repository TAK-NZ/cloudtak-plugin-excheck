/**
 * Whether the user is at a desktop: a wide window and a pointer that is a mouse or a trackpad, which is what a spreadsheet-style editor
 * needs. A phone, and a tablet used by touch, keep the page of the editor. Asked of the browser when it is needed, not of the device
 */
export function isDesktop(): boolean {
    return typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        && window.matchMedia('(min-width: 992px) and (pointer: fine)').matches;
}
