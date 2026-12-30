"use client";
import { useCallback, useMemo, useState } from "react";
import { AssignContext, initialAssign, type AssignState } from "./assign-store";

export function AssignProvider({ children }: { children: React.ReactNode }) {
  const [state, set] = useState<AssignState>(initialAssign);
  const setState = useCallback((patch: Partial<AssignState>) => set((s) => ({ ...s, ...patch })), []);
  const open = useCallback((prefill?: Partial<AssignState>) => set(() => ({ ...initialAssign, ...prefill, open: true, prefilled: Boolean(prefill && ((prefill.personIds?.length ?? 0) > 0 || prefill.date)) })), []);
  const close = useCallback(() => set((s) => ({ ...s, open: false })), []);
  const reset = useCallback(() => set(initialAssign), []);
  const value = useMemo(() => ({ state, setState, open, close, reset }), [state, setState, open, close, reset]);
  return <AssignContext.Provider value={value}>{children}</AssignContext.Provider>;
}
