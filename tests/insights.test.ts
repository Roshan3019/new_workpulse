import { describe, expect, it } from "vitest";
import { buildDay } from "@/features/schedule/day";
import { axisRangeForDays } from "@/features/calendar/gantt-layout";
import { freePeopleByHour, peakHour } from "@/features/today/insights";
import type { Person } from "@/lib/types";

const a: Person = { id: "a", name: "A", email: "a@t.co", role: "member", active: true, teamIds: [], workingDays: [1, 2, 3, 4, 5], workStart: "10:00", workEnd: "19:00", color: "#000" };
const b: Person = { ...a, id: "b", name: "B", workStart: "12:00", workEnd: "21:00" };
const MON = "2026-12-28";

describe("freePeopleByHour", () => {
  it("counts free people per hour from the day free slots", () => {
    const days = [buildDay(a, MON, [], [], [], []), buildDay(b, MON, [], [], [], [])];
    const buckets = freePeopleByHour(days, axisRangeForDays([a, b]));
    const at = (hhmm: string) => buckets.find((x) => x.startMin === Number(hhmm.split(":")[0]) * 60 + Number(hhmm.split(":")[1]))?.count;
    expect(at("10:00")).toBe(1); // only A
    expect(at("12:00")).toBe(2); // both
    expect(at("18:00")).toBe(2);
    expect(at("19:00")).toBe(1); // only B (A ends 19:00)
    expect(at("20:00")).toBe(1);
  });

  it("finds the first peak hour", () => {
    const days = [buildDay(a, MON, [], [], [], []), buildDay(b, MON, [], [], [], [])];
    const peak = peakHour(freePeopleByHour(days, axisRangeForDays([a, b])));
    expect(peak?.count).toBe(2);
    expect(peak?.startMin).toBe(12 * 60);
  });

  it("returns no peak on a holiday", () => {
    const days = [buildDay(a, MON, [], [], [], [{ id: "h", date: MON, name: "Holiday" }])];
    expect(peakHour(freePeopleByHour(days, axisRangeForDays([a])))).toBeNull();
  });
});
