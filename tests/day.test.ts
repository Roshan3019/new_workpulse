import { describe, expect, it } from "vitest";
import { buildDay } from "@/features/schedule/day";
import { people, tasks, workBlocks, unavailability } from "@/lib/sample-data";
import { wallToISO } from "@/lib/time";
import type { WorkBlock } from "@/lib/types";

describe("buildDay", () => {
  it("marks a holiday and shows no free time", () => {
    const day = buildDay(people[0], "2026-12-25", workBlocks, unavailability, tasks, [{ id: "h", date: "2026-12-25", name: "Christmas" }]);
    expect(day.isHoliday).toBe(true);
    expect(day.free).toHaveLength(0);
  });

  it("only includes blocks scheduled on that date", () => {
    const rohan = people[0]; // works Mon–Sat 10:00–19:00 (540 min)
    const onDay: WorkBlock = { id: "wb-x", taskId: "t-8", personId: rohan.id, startsAt: wallToISO("2026-12-28", "11:00"), endsAt: wallToISO("2026-12-28", "14:00"), isHold: false, holdLabel: null };
    const otherDay: WorkBlock = { id: "wb-y", taskId: "t-8", personId: rohan.id, startsAt: wallToISO("2026-12-29", "11:00"), endsAt: wallToISO("2026-12-29", "14:00"), isHold: false, holdLabel: null };
    const day = buildDay(rohan, "2026-12-28", [onDay, otherDay], [], tasks, []);
    expect(day.isWorkingDay).toBe(true);
    expect(day.blocks).toHaveLength(1);
    expect(day.blocks[0].startMin).toBe(660); // 11:00
    expect(day.blocks[0].endMin).toBe(840); // 14:00
    const totalFree = day.free.reduce((acc, f) => acc + (f.endMin - f.startMin), 0);
    const work = day.blocks.reduce((acc, b) => acc + (b.endMin - b.startMin), 0);
    expect(work).toBe(180);
    expect(totalFree + work).toBe(9 * 60); // 10:00–19:00
  });

  it("shows approved leave for the whole day", () => {
    const sara = people.find((p) => p.id === "p-sara")!;
    const leave = [{ id: "u-x", personId: sara.id, kind: "leave" as const, startsAt: wallToISO("2026-12-28", "00:00"), endsAt: wallToISO("2026-12-28", "23:59"), approval: "approved" as const, note: "Personal day" }];
    const day = buildDay(sara, "2026-12-28", [], leave, [], []);
    expect(day.leaveToday).toBe(true);
    expect(day.free).toHaveLength(0);
  });
});
