import { describe, expect, it } from "vitest";
import { bookingSpan, findSlots, DAY_MS, type Busy } from "@/lib/rules";
import { istMidnightMs, shiftDateKey, wallMinutesMs } from "@/lib/time";
import type { Person } from "@/lib/types";

const MON = "2026-12-28"; // Monday in IST
const SAT = "2027-01-02";
const H = 60 * 60_000;

const ana: Person = {
  id: "a", name: "Ana", email: "a@t.co", role: "member", active: true,
  teamIds: [], workingDays: [1, 2, 3, 4, 5], workStart: "10:00", workEnd: "19:00", color: "#000",
};
const ben: Person = { ...ana, id: "b", name: "Ben" };

const busy = (dateKey: string, startMin: number, endMin: number): Busy => ({
  span: bookingSpan(dateKey, startMin, endMin), kind: "block", label: "Work",
});

function run(over: Partial<Parameters<typeof findSlots>[0]> & { busy?: Record<string, Busy[]> } = {}) {
  const { busy: table = {}, ...rest } = over;
  return findSlots({
    people: [ana],
    holidayKeys: new Set(),
    busyFor: (pid, dateKey) => table[`${pid}|${dateKey}`] ?? [],
    fromMs: wallMinutesMs(MON, 9 * 60),
    untilMs: istMidnightMs(MON) + 7 * DAY_MS,
    durationMs: 3 * H,
    ...rest,
  });
}

const at = (ms: number) => new Date(ms).toISOString();

describe("findSlots", () => {
  it("returns the earliest slot at the start of working hours", () => {
    const [first] = run();
    expect(first.personName).toBe("Ana");
    expect(first.dateKey).toBe(MON);
    expect(at(first.start)).toBe(at(wallMinutesMs(MON, 10 * 60)));
    expect(first.end - first.start).toBe(3 * H);
  });

  it("rounds a start from now up to the next 15 minutes", () => {
    const [first] = run({ fromMs: wallMinutesMs(MON, 14 * 60 + 20) });
    expect(at(first.start)).toBe(at(wallMinutesMs(MON, 14 * 60 + 30)));
  });

  it("skips busy time and starts after it", () => {
    const [first] = run({ busy: { [`a|${MON}`]: [busy(MON, 10 * 60, 12 * 60)] } });
    expect(at(first.start)).toBe(at(wallMinutesMs(MON, 12 * 60)));
  });

  it("never joins two free gaps into one slot", () => {
    // Free 10:00–12:00 and 13:00–19:00. Three hours must start at 13:00.
    const [first] = run({ busy: { [`a|${MON}`]: [busy(MON, 12 * 60, 13 * 60)] } });
    expect(at(first.start)).toBe(at(wallMinutesMs(MON, 13 * 60)));
  });

  it("uses a two-hour gap when that is long enough", () => {
    const [first] = run({ durationMs: 2 * H, busy: { [`a|${MON}`]: [busy(MON, 12 * 60, 13 * 60)] } });
    expect(at(first.start)).toBe(at(wallMinutesMs(MON, 10 * 60)));
  });

  it("skips a holiday", () => {
    const [first] = run({ holidayKeys: new Set([MON]) });
    expect(first.dateKey).toBe(shiftDateKey(MON, 1));
  });

  it("skips non-working days", () => {
    const [first] = run({ fromMs: wallMinutesMs(SAT, 9 * 60), untilMs: istMidnightMs(SAT) + 7 * DAY_MS });
    expect(first.dateKey).toBe(shiftDateKey(SAT, 2)); // Monday
  });

  it("rejects a slot that is longer than the working day", () => {
    expect(run({ durationMs: 10 * H })).toEqual([]);
  });

  it("only offers people who are schedulable", () => {
    const inactive = { ...ben, active: false };
    const found = findSlots({
      people: [inactive, ana], holidayKeys: new Set(), busyFor: () => [],
      fromMs: wallMinutesMs(MON, 9 * 60), untilMs: istMidnightMs(MON) + DAY_MS, durationMs: H,
    });
    expect(found.every((f) => f.personId === "a")).toBe(true);
  });

  it("ranks by earliest start, then by name", () => {
    const found = findSlots({
      people: [ben, ana], holidayKeys: new Set(), busyFor: (pid) => (pid === "a" ? [busy(MON, 10 * 60, 11 * 60)] : []),
      fromMs: wallMinutesMs(MON, 9 * 60), untilMs: istMidnightMs(MON) + DAY_MS, durationMs: H, limit: 2,
    });
    expect(found.map((f) => f.personName)).toEqual(["Ben", "Ana"]);
  });

  it("offers one slot per free gap, so three results come from three different gaps", () => {
    const found = run({ durationMs: H });
    expect(found).toHaveLength(3);
    expect(new Set(found.map((f) => f.dateKey)).size).toBe(3);
  });

  it("can be limited to chosen people", () => {
    const found = findSlots({
      people: [ana, ben], personIds: ["b"], holidayKeys: new Set(), busyFor: () => [],
      fromMs: wallMinutesMs(MON, 9 * 60), untilMs: istMidnightMs(MON) + DAY_MS, durationMs: H,
    });
    expect(found.every((f) => f.personId === "b")).toBe(true);
  });

  it("finds nothing when the window ends before a slot fits", () => {
    // Window ends at 12:00 on Monday: 10:00–12:00 is too short for three hours.
    expect(run({ untilMs: wallMinutesMs(MON, 12 * 60) })).toEqual([]);
  });

  it("returns nothing for a window that ends before it starts", () => {
    expect(run({ untilMs: wallMinutesMs(MON, 8 * 60) })).toEqual([]);
  });

  it("returns nothing for a length that is not a 15-minute multiple", () => {
    expect(run({ durationMs: 50 * 60_000 })).toEqual([]);
    expect(run({ durationMs: 0 })).toEqual([]);
  });

  it("uses Asia/Kolkata days: a window that starts at IST midnight starts Monday, not Sunday", () => {
    const [first] = run({ fromMs: istMidnightMs(MON) - H });
    expect(first.dateKey).toBe(MON);
    expect(at(first.start)).toBe(at(wallMinutesMs(MON, 10 * 60)));
  });
});
