import { describe, expect, it } from "vitest";
import type { PersonDay } from "@/features/schedule/day";
import { personStatus } from "@/features/today/status";
import { todayKey } from "@/lib/time";

// Working 9 AM to 6 PM, booked 10 AM to 4 PM, free 9-10 and 4-6. Times are minutes since IST midnight.
const dateKey = todayKey(new Date("2026-12-28T10:00:00+05:30"));

function day(overrides: Partial<PersonDay> = {}): PersonDay {
  return {
    person: { id: "p", name: "Dev", email: "", role: "member", active: true, membershipId: "m", teamIds: [], workingDays: [1, 2, 3, 4, 5, 6], workStart: "09:00", workEnd: "18:00", color: "#000" },
    dateKey,
    holds: [],
    isHoliday: false,
    isWorkingDay: true,
    items: [],
    leaveToday: false,
    blocks: [{ kind: "block", startMin: 600, endMin: 960, label: "Website edit" }],
    free: [
      { kind: "free", startMin: 540, endMin: 600, label: "Free" },
      { kind: "free", startMin: 960, endMin: 1080, label: "Free" },
    ],
    ...overrides,
  };
}


describe("personStatus (Today row text)", () => {
  it("says what they are working on and until when", () => {
    const s = personStatus(day(), 600);
    expect(s.state).toBe("working");
    expect(s.summary).toBe("Working: Website edit until 4 PM");
  });

  it("says when the current free time ends", () => {
    const s = personStatus(day(), 570);
    expect(s.state).toBe("free");
    expect(s.summary).toBe("Free until 10 AM");
  });

  it("says when free time starts when they are between slots outside any booking", () => {
    const s = personStatus(day({ blocks: [], free: [{ kind: "free", startMin: 1020, endMin: 1080, label: "Free" }] }), 600);
    expect(s.state).toBe("later");
    expect(s.summary).toBe("Free from 5 PM");
  });

  it("reports the next booking after now", () => {
    const d = day({ blocks: [{ kind: "block", startMin: 840, endMin: 900, label: "Packaging" }] });
    expect(personStatus(d, 570).next).toBe("Next: Packaging at 2 PM");
    expect(personStatus(d, 900).next).toBeNull();
  });

  it("reports leave, holiday and day off before anything else", () => {
    expect(personStatus(day({ leaveToday: true }), 600).summary).toBe("On leave");
    expect(personStatus(day({ isHoliday: true }), 600).summary).toBe("Holiday");
    expect(personStatus(day({ isWorkingDay: false }), 600).summary).toBe("Off today");
  });

  it("says the day is done when no free time is left", () => {
    const s = personStatus(day({ free: [] }), 1200);
    expect(s.state).toBe("done");
    expect(s.summary).toBe("No free time left today");
  });
});
