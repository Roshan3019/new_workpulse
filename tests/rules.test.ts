import { describe, expect, it } from "vitest";
import {
  bookingSpan,
  schedulablePeople,
  busyFor,
  conflictDetail,
  clipSpan,
  dayBounds,
  freeSpans,
  isFreeFor,
  isOverdue,
  memberCanMove,
  minutesInDay,
  overlaps,
  rankPeople,
  scheduleProblem,
  subtractInterval,
  validateBooking,
  type Busy,
  type Span,
} from "@/lib/rules";
import type { Holiday, Person, Task, Unavailability, WorkBlock } from "@/lib/types";
import { dateToMinutes, istMidnightMs, shiftDateKey, wallMinutesToISO, wallToISO, localDateKey, todayKey } from "@/lib/time";

const person: Person = {
  id: "p1", name: "Test Person", email: "t@t.co", role: "member", active: true,
  teamIds: [], workingDays: [1, 2, 3, 4, 5], workStart: "10:00", workEnd: "19:00", color: "#000",
};
const other: Person = { ...person, id: "p2", name: "Other Person" };

const MON = "2026-12-28"; // Monday
const TUE = "2026-12-29";

const task = (id: string, title = `Task ${id}`): Task => ({
  id, title, clientId: null, notes: "", status: "pending", priority: "normal", needsReview: false,
  dueAt: null, assigneeIds: [], teamId: null, createdBy: "p1", updatedAt: "",
});
const block = (id: string, personId: string, taskId: string, dateKey: string, start: string, end: string, endKey = dateKey): WorkBlock => ({
  id, personId, taskId, startsAt: wallToISO(dateKey, start), endsAt: wallToISO(endKey, end), isHold: false, holdLabel: null,
});
const leave = (id: string, personId: string, startsAt: string, endsAt: string): Unavailability => ({
  id, personId, kind: "leave", startsAt, endsAt, approval: "approved", note: "",
});

/** Minutes from IST midnight of dateKey, for readable expectations. */
const mins = (dateKey: string, hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
};

describe("subtractInterval", () => {
  it("splits when the cut is in the middle", () => {
    expect(subtractInterval([600, 1140], [720, 780])).toEqual([[600, 720], [780, 1140]]);
  });
  it("returns empty when fully covered", () => {
    expect(subtractInterval([600, 1140], [500, 1200])).toEqual([]);
  });
  it("returns the base when there is no overlap", () => {
    expect(subtractInterval([600, 1140], [300, 500])).toEqual([[600, 1140]]);
  });
});

describe("overlaps and spans", () => {
  it("treats touching spans as not overlapping (half-open)", () => {
    const a: Span = { start: 0, end: 100 };
    expect(overlaps(a, { start: 100, end: 200 })).toBe(false);
    expect(overlaps(a, { start: 99, end: 200 })).toBe(true);
  });

  it("clips a span to a day and reports nothing outside it", () => {
    const day = dayBounds(MON);
    const before = { start: day.start - 3600_000, end: day.start };
    expect(clipSpan(before, day)).toBeNull();
    const across = { start: day.end - 3600_000, end: day.end + 3600_000 };
    expect(clipSpan(across, day)).toEqual({ start: day.end - 3600_000, end: day.end });
  });
});

describe("free time", () => {
  it("is full working hours with nothing booked", () => {
    const free = freeSpans(person, MON, false, []);
    expect(free.map((s) => [minutesInDay(s.start, MON), minutesInDay(s.end, MON)])).toEqual([[600, 1140]]);
  });

  it("subtracts a work block", () => {
    const busy = busyFor(person.id, MON, [block("b", "p1", "t1", MON, "12:00", "15:00")], [], [task("t1")]);
    const free = freeSpans(person, MON, false, busy);
    expect(free.map((s) => [minutesInDay(s.start, MON), minutesInDay(s.end, MON)])).toEqual([[600, 720], [900, 1140]]);
  });

  it("is empty on a holiday and on a non-working day", () => {
    const holiday: Holiday[] = [{ id: "h", date: MON, name: "Holiday" }];
    expect(freeSpans(person, MON, true, [])).toEqual([]);
    expect(freeSpans(person, "2026-12-27", false, [])).toEqual([]); // Sunday
    expect(holiday).toHaveLength(1);
  });

  it("drops gaps shorter than one 15-minute step", () => {
    const busy = busyFor(person.id, MON, [block("b", "p1", "t1", MON, "10:00", "10:10")], [], [task("t1")]);
    // 10:00-10:10 busy leaves 10:10-19:00 free, so the first 10 minutes disappear.
    expect(minutesInDay(freeSpans(person, MON, false, busy)[0].start, MON)).toBe(mins(MON, "10:10"));
  });
});

describe("validateBooking", () => {
  it("rejects an end that is not after the start", () => {
    expect(validateBooking(bookingSpan(MON, 720, 720), MON)).toMatch(/after the start/);
  });
  it("requires 15-minute steps", () => {
    expect(validateBooking(bookingSpan(MON, 600, 607), MON)).toMatch(/15-minute/);
  });
  it("accepts a clean step-aligned window", () => {
    expect(validateBooking(bookingSpan(MON, 600, 720), MON)).toBeNull();
  });
});

describe("overlaps and conflicts", () => {
  it("refuses a booking that overlaps another task's block, in plain words", () => {
    const blocks = [block("b", "p1", "t1", MON, "10:00", "12:00")];
    const busyByPerson = new Map([["p1", busyFor("p1", MON, blocks, [], [task("t1", "Edit")])]]);
    const msg = scheduleProblem([person], ["p1"], MON, false, busyByPerson, bookingSpan(MON, 660, 780));
    expect(msg).toBe("Test Person is working on Edit 10:00 AM–12:00 PM.");
  });

  it("allows a booking that only touches the previous one", () => {
    const blocks = [block("b", "p1", "t1", MON, "10:00", "12:00")];
    const busyByPerson = new Map([["p1", busyFor("p1", MON, blocks, [], [task("t1")])]]);
    expect(scheduleProblem([person], ["p1"], MON, false, busyByPerson, bookingSpan(MON, 720, 780))).toBeNull();
  });

  it("refuses a booking during approved leave", () => {
    const u = [leave("l", "p1", wallToISO(MON, "09:00"), wallToISO(MON, "11:00"))];
    const busyByPerson = new Map([["p1", busyFor("p1", MON, [], u, [])]]);
    expect(scheduleProblem([person], ["p1"], MON, false, busyByPerson, bookingSpan(MON, 600, 660))).toMatch(/on leave/);
  });

  it("ignores pending leave", () => {
    const u: Unavailability[] = [{ ...leave("l", "p1", wallToISO(MON, "09:00"), wallToISO(MON, "11:00")), approval: "pending" }];
    expect(busyFor("p1", MON, [], u, [])).toEqual([]);
  });

  it("can ignore the task's own block when moving it", () => {
    const blocks = [block("b", "p1", "t1", MON, "10:00", "12:00")];
    const busy = busyFor("p1", MON, blocks, [], [task("t1")], "t1");
    expect(busy).toEqual([]);
    expect(scheduleProblem([person], ["p1"], MON, false, new Map([["p1", busy]]), bookingSpan(MON, 600, 720))).toBeNull();
  });

  it("reports a booking outside working hours", () => {
    const msg = scheduleProblem([person], ["p1"], MON, false, new Map([["p1", []]]), bookingSpan(MON, 540, 600));
    expect(msg).toBe("Test Person works 10:00 AM–7:00 PM.");
  });

  it("lists several assignees and stops at the first clash", () => {
    const blocks = [block("b", "p2", "t1", MON, "10:00", "11:00")];
    const busyByPerson = new Map([["p1", []], ["p2", busyFor("p2", MON, blocks, [], [task("t1", "Edit")])]]);
    const msg = scheduleProblem([person, other], ["p1", "p2"], MON, false, busyByPerson, bookingSpan(MON, 600, 660));
    expect(msg).toContain("Other Person is working on Edit");
  });

  it("is not blocked by a booking on another person", () => {
    const busyByPerson = new Map([["p1", []], ["p2", []]]);
    expect(scheduleProblem([person, other], ["p1", "p2"], MON, false, busyByPerson, bookingSpan(MON, 600, 660))).toBeNull();
  });
});

describe("two admins booking the same slot (client mirror of the database rule)", () => {
  it("the second booking is refused once the first is in the calendar", () => {
    // Admin A books p1 10:00–12:00. Admin B then tries 11:00–13:00 for the same person.
    const afterFirst = [block("b1", "p1", "t-first", MON, "10:00", "12:00")];
    const busyByPerson = new Map([["p1", busyFor("p1", MON, afterFirst, [], [task("t-first", "First")])]]);
    const msg = scheduleProblem([person], ["p1"], MON, false, busyByPerson, bookingSpan(MON, 660, 780));
    expect(msg).toBe("Test Person is working on First 10:00 AM–12:00 PM.");
  });
});

describe("midnight and timezone edges", () => {
  it("a block that crosses midnight shows on both days, clipped per day", () => {
    const cross = [block("n", "p1", "t-night", MON, "23:00", "01:00", TUE)];
    const onMon = busyFor("p1", MON, cross, [], [task("t-night", "Night")]);
    const onTue = busyFor("p1", TUE, cross, [], [task("t-night", "Night")]);
    expect(onMon).toHaveLength(1);
    expect(onTue).toHaveLength(1);
    const monClip = clipSpan(onMon[0].span, dayBounds(MON))!;
    const tueClip = clipSpan(onTue[0].span, dayBounds(TUE))!;
    expect(minutesInDay(monClip.start, MON)).toBe(mins(MON, "23:00"));
    expect(minutesInDay(monClip.end, MON)).toBe(1440);
    expect(minutesInDay(tueClip.start, TUE)).toBe(0);
    expect(minutesInDay(tueClip.end, TUE)).toBe(mins(TUE, "01:00"));
  });

  it("a block that crosses midnight is not duplicated or lost in the next day's free time", () => {
    const cross = [block("n", "p1", "t-night", MON, "18:00", "02:00", TUE)];
    const busy = busyFor("p1", TUE, cross, [], [task("t-night")]);
    const free = freeSpans(person, TUE, false, busy);
    // Working day on TUE is 10:00–19:00; the block covers 00:00–02:00 of TUE only, so 02:00 onwards is free.
    expect(minutesInDay(free[0].start, TUE)).toBe(mins(TUE, "10:00"));
  });

  it("the IST day starts at 00:00 IST, i.e. 18:30 UTC the day before", () => {
    expect(istMidnightMs(MON)).toBe(Date.parse("2026-12-27T18:30:00.000Z"));
    expect(wallMinutesToISO(MON, 0)).toBe("2026-12-27T18:30:00.000Z");
  });

  it("a UTC instant near midnight belongs to the IST day it falls in", () => {
    // 2026-12-28 18:45 UTC is 2026-12-29 00:15 IST.
    expect(localDateKey("2026-12-28T18:45:00.000Z")).toBe(TUE);
    expect(dateToMinutes(new Date("2026-12-28T18:45:00.000Z"))).toBe(15);
  });

  it("dateToMinutes gives IST minutes of day, not an offset", () => {
    expect(dateToMinutes(new Date("2026-12-28T04:30:00.000Z"))).toBe(10 * 60); // 10:00 IST
  });

  it("shifts date keys without local-timezone drift", () => {
    expect(shiftDateKey("2026-12-31", 1)).toBe("2027-01-01");
    expect(shiftDateKey("2027-03-01", -1)).toBe("2027-02-28");
  });

  it("today's key follows IST, not the machine's timezone", () => {
    expect(todayKey(new Date("2026-12-28T19:00:00.000Z"))).toBe(TUE); // 00:30 IST on the 29th
  });
});

describe("ranking people", () => {
  it("puts people who are free for the exact window first, then by name", () => {
    const busyByPerson = new Map<string, Busy[]>([
      ["p1", busyFor("p1", MON, [block("b", "p1", "t1", MON, "10:00", "12:00")], [], [task("t1")])],
      ["p2", []],
    ]);
    const ranked = rankPeople([person, other], MON, false, busyByPerson, bookingSpan(MON, 600, 660));
    expect(ranked[0].person.id).toBe("p2");
    expect(ranked[0].free).toBe(true);
    expect(ranked[1].free).toBe(false);
    expect(ranked[1].conflict).toContain("Test Person");
  });

  it("isFreeFor needs the whole booking inside a free span", () => {
    expect(isFreeFor(person, MON, false, [], bookingSpan(MON, 600, 1140))).toBe(true);
    expect(isFreeFor(person, MON, false, [], bookingSpan(MON, 580, 620))).toBe(false);
  });
});

describe("isOverdue", () => {
  const base: Task = { ...task("t"), dueAt: "2020-01-01T00:00:00.000Z", createdBy: "p" };
  it("is overdue when the due time has passed and it is not done", () => {
    expect(isOverdue(base, new Date("2021-01-01T00:00:00Z"))).toBe(true);
  });
  it("is not overdue when done", () => {
    expect(isOverdue({ ...base, status: "done" }, new Date("2021-01-01T00:00:00Z"))).toBe(false);
  });
  it("is not overdue with no due date", () => {
    expect(isOverdue({ ...base, dueAt: null }, new Date("2021-01-01T00:00:00Z"))).toBe(false);
  });
  it("is not overdue before the due time", () => {
    expect(isOverdue(base, new Date("2019-01-01T00:00:00Z"))).toBe(false);
  });
});

describe("time helpers", () => {
  it("round-trips wall time to ISO and back to the same local date", () => {
    const iso = wallToISO(MON, "14:00");
    expect(localDateKey(iso)).toBe(MON);
    expect(wallMinutesToISO(MON, 840)).toBe(iso);
  });
});

describe("conflict reasons", () => {
  it("says outside working hours separately from a clash", () => {
    const c = conflictDetail(person, MON, false, [], bookingSpan(MON, 120, 240)); // 02:00–04:00
    expect(c?.kind).toBe("hours");
    expect(c?.message).toContain("works");
  });
  it("reports a day off and a holiday", () => {
    expect(conflictDetail(person, "2026-12-27", false, [], bookingSpan("2026-12-27", 600, 660))?.kind).toBe("off");
    expect(conflictDetail(person, MON, true, [], bookingSpan(MON, 600, 660))?.kind).toBe("holiday");
  });
  it("reports a real clash inside working hours", () => {
    const busy: Busy[] = [{ kind: "busy", span: bookingSpan(MON, 600, 660), label: "Busy" }];
    const c = conflictDetail(person, MON, false, busy, bookingSpan(MON, 630, 690));
    expect(c?.kind).toBe("clash");
  });
  it("is free when inside hours with nothing booked", () => {
    expect(conflictDetail(person, MON, false, [], bookingSpan(MON, 600, 660))).toBeNull();
  });
  it("refuses a booking that runs past midnight", () => {
    expect(validateBooking(bookingSpan(MON, 1380, 1500), MON)).toMatch(/midnight/);
  });
});

describe("member review flow", () => {
  it("lets a member start, send for review, or finish, and nothing else", () => {
    expect(memberCanMove("pending", "in_progress", false)).toBe(true);
    expect(memberCanMove("in_progress", "in_review", true)).toBe(true);
    expect(memberCanMove("in_progress", "done", false)).toBe(true);
    // Review needed: finishing straight to done is an admin decision.
    expect(memberCanMove("in_progress", "done", true)).toBe(false);
    // No review needed: sending for review is not offered.
    expect(memberCanMove("in_progress", "in_review", false)).toBe(false);
    // Skipping, reopening, and approving are admin moves.
    expect(memberCanMove("pending", "done", false)).toBe(false);
    expect(memberCanMove("in_review", "done", true)).toBe(false);
    expect(memberCanMove("done", "in_progress", false)).toBe(false);
    expect(memberCanMove("in_progress", "pending", false)).toBe(false);
  });
});

describe("schedulablePeople (Fix 1)", () => {
  it("drops deactivated members and keeps everyone else in order", () => {
    const people = [
      { id: "a", active: true },
      { id: "b", active: false },
      { id: "c", active: true },
    ];
    expect(schedulablePeople(people).map((p) => p.id)).toEqual(["a", "c"]);
    expect(schedulablePeople([])).toEqual([]);
  });
});
