import { useEffect } from 'react';

/**
 * While `isOpen` is true, marks the document so the primary content area (#app-main-content) is
 * hidden behind any right-side contextual drawer (see .contextual-drawer-right / body.drawer-open
 * in index.css). Automatically restores main-content visibility on close or unmount, even if the
 * component unmounts without onClose having run.
 */
export function useBodyDrawerLock(isOpen: boolean): void {
  useEffect(() => {
    if (!isOpen) return;
    document.body.classList.add('drawer-open');
    return () => { document.body.classList.remove('drawer-open'); };
  }, [isOpen]);
}
