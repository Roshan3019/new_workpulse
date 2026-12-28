import { describe, expect, it } from "vitest";
import { freeWallIntervals, isOverdue, subtractInterval, rankPeopleByFree, busyItemsFor, type BusyItem } from "@/lib/rules";
import type { Person, Task } from "@/lib/types";
import { wallMinutesToISO, wallToISO, localDateKey } from "@/lib/time";

const person: Person = {
  id: "p1", name: "Test Person", email: "t@t.co", role: "member", active: true,
  teamIds: [], workingDays: [1, 2, 3, 4, 5], workStart: "10:00", workEnd: "19:00", color: "#000",
};

const dateKey = "2026-12-28"; // Monday
function busy(start: string, end: string, label = "Work"): BusyItem {
  return { startsAt: wallToISO(dateKey, start), endsAt: wallToISO(dateKey, end), kind: "block", label };
}

describe("subtractInterval", () => {
  it("splits when cut is in the middle", () => { expect(subtractInterval([600, 1140], [720, 780])).toEqual([[600, 720], [780, 1140]]); });
  it("returns empty when fully covered", () => { expect(subtractInterval([600, 1140], [500, 1200])).toEqual([]); });
  it("returns base when no overlap", () => { expect(subtractInterval([600, 1140], [300, 500])).toEqual([[600, 1140]]); });
});

describe("freeWallIntervals", () => {
  it("gives full working hours with no busy", () => {
    expect(freeWallIntervals(person, 1, false, [])).toEqual([[600, 1140]]);
  });
  it("subtracts a work block", () => {
    expect(freeWallIntervals(person, 1, false, [busy("12:00", "15:00")])).toEqual([[600, 720], [900, 1140]]);
  });
  it("returns nothing on a holiday", () => {
    expect(freeWallIntervals(person, 1, true, [])).toEqual([]);
  });
  it("returns nothing on a non-working day", () => {
    expect(freeWallIntervals(person, 0, false, [])).toEqual([]);
  });
});

describe("isOverdue", () => {
  const base: Task = { id: "t", title: "x", clientId: null, notes: "", status: "pending", priority: "normal", needsReview: false, dueAt: "2020-01-01T00:00:00.000Z", assigneeIds: [], teamId: null, createdBy: "p", updatedAt: "2020-01-01T00:00:00.000Z" };
  it("is overdue when due passed and not done", () => { expect(isOverdue(base, new Date("2021-01-01T00:00:00Z"))).toBe(true); });
  it("is not overdue when done", () => { expect(isOverdue({ ...base, status: "done" }, new Date("2021-01-01T00:00:00Z"))).toBe(false); });
  it("is not overdue with no due date", () => { expect(isOverdue({ ...base, dueAt: null }, new Date("2021-01-01T00:00:00Z"))).toBe(false); });
  it("is not overdue before due", () => { expect(isOverdue(base, new Date("2019-01-01T00:00:00Z"))).toBe(false); });
});

describe("rankPeopleByFree", () => {
  it("puts free people first and reports conflicts in plain words", () => {
    const other: Person = { ...person, id: "p2", name: "Busy Person" };
    const busyByPerson = new Map<string, BusyItem[]>([["p1", []], ["p2", [busy("10:00", "12:00")]]]);
    const ranked = rankPeopleByFree([other, person], dateKey, false, busyByPerson, 600, 720);
    expect(ranked[0].person.id).toBe("p1");
    expect(ranked[0].free).toBe(true);
    expect(ranked[1].free).toBe(false);
    expect(ranked[1].conflict).toContain("Busy Person");
  });
});

describe("busyItemsFor", () => {
  it("includes approved leave and work blocks", () => {
    const tasks: Task[] = [{ id: "t1", title: "Edit", clientId: null, notes: "", status: "in_progress", priority: "normal", needsReview: false, dueAt: null, assigneeIds: ["p1"], teamId: null, createdBy: "p", updatedAt: "" }];
    const blocks = [{ id: "wb", taskId: "t1", personId: "p1", startsAt: wallToISO(dateKey, "10:00"), endsAt: wallToISO(dateKey, "12:00") }];
    const items = busyItemsFor("p1", blocks, [], tasks, dateKey);
    expect(items).toHaveLength(1);
    expect(items[0].label).toBe("Edit");
  });
});

describe("time helpers", () => {
  it("round-trips wall time to ISO and local date", () => {
    const iso = wallToISO("2026-12-28", "14:00");
    expect(localDateKey(iso)).toBe("2026-12-28");
    expect(wallMinutesToISO("2026-12-28", 840)).toBe(iso);
  });
});
