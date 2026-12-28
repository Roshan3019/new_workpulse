"use client";
import { createContext, useContext } from "react";
import type { Person } from "@/lib/types";

export interface AssignState {
  open: boolean;
  step: 1 | 2 | 3;
  title: string;
  clientId: string | null;
  newClientName: string;
  dueDate: string;
  notes: string;
  priority: "normal" | "urgent";
  teamId: string | null;
  needsReview: boolean;
  date: string;
  hours: number;
  scheduleLater: boolean;
  start: string;
  end: string;
  personId: string | null;
  conflict: string | null;
  prefilled: boolean;
}

export const initialAssign: AssignState = {
  open: false, step: 1, title: "", clientId: null, newClientName: "", dueDate: "", notes: "",
  priority: "normal", teamId: null, needsReview: false, date: "", hours: 2, scheduleLater: false,
  start: "10:00", end: "12:00", personId: null, conflict: null, prefilled: false,
};

export interface AssignContextValue {
  state: AssignState;
  setState: (patch: Partial<AssignState>) => void;
  open: (prefill?: Partial<AssignState>) => void;
  close: () => void;
  reset: () => void;
}
export const AssignContext = createContext<AssignContextValue | null>(null);
export function useAssign(): AssignContextValue {
  const ctx = useContext(AssignContext);
  if (!ctx) throw new Error("useAssign must be used inside AssignProvider");
  return ctx;
}
export type { Person };
