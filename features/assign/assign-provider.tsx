"use client";
import { useCallback, useMemo, useRef, useState } from "react";
import { AssignContext, initialAssign, type AssignState } from "./assign-store";

export function AssignProvider({ children }: { children: React.ReactNode }) {
  const [state, set] = useState<AssignState>(initialAssign);
  const setState = useCallback((patch: Partial<AssignState>) => set((s) => ({ ...s, ...patch })), []);
  // Keyboard users get back to the control that opened the panel (WCAG 2.4.3).
  const opener = useRef<HTMLElement | null>(null);
  const open = useCallback((prefill?: Partial<AssignState>) => {
    opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    set(() => ({ ...initialAssign, ...prefill, open: true, prefilled: Boolean(prefill && ((prefill.personIds?.length ?? 0) > 0 || prefill.date)) }));
  }, []);
  const close = useCallback(() => {
    set((s) => ({ ...s, open: false }));
    const el = opener.current;
    opener.current = null;
    if (el) requestAnimationFrame(() => { if (el.isConnected) el.focus(); });
  }, []);
  const reset = useCallback(() => set(initialAssign), []);
  const value = useMemo(() => ({ state, setState, open, close, reset }), [state, setState, open, close, reset]);
  return <AssignContext.Provider value={value}>{children}</AssignContext.Provider>;
}
