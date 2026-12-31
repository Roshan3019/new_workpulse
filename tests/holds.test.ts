import { describe, expect, it } from "vitest";
import { buildDay } from "@/features/schedule/day";
import { busyFor, findSlots, holdsFor } from "@/lib/rules";
import { people, tasks, unavailability } from "@/lib/sample-data";
import { wallToISO } from "@/lib/time";
import type { WorkBlock } from "@/lib/types";

const aisha = people.find((p) => p.id === "p-aisha")!;
const dev = people.find((p) => p.id === "p-dev")!;
const DAY = "2027-01-04";

const hold = (id: string, personId: string, start: string, end: string, label: string, dateKey = DAY): WorkBlock => ({
  id,
  taskId: null,
  personId,
  startsAt: wallToISO(dateKey, start),
  endsAt: wallToISO(dateKey, end),
  isHold: true,
  holdLabel: label,
});

describe("holds (pencil-in)", () => {
  it("a hold is not busy, so Free now and bookings still see the time as clear", () => {
    const blocks = [hold("h-1", aisha.id, "10:00", "11:00", "Acme pitch")];
    expect(busyFor(aisha.id, DAY, blocks, [], tasks)).toEqual([]);
  });

  it("holdsFor returns the hold for its person and day only", () => {
    const blocks = [
      hold("h-1", aisha.id, "10:00", "11:00", "Acme pitch"),
      hold("h-2", dev.id, "10:00", "11:00", "Other"),
      hold("h-3", aisha.id, "10:00", "11:00", "Next week", "2027-01-11"),
    ];
    const found = holdsFor(aisha.id, DAY, blocks);
    expect(found.map((h) => [h.id, h.label])).toEqual([["h-1", "Acme pitch"]]);
  });

  it("a hold without a label still shows, as Hold", () => {
    const blocks = [{ ...hold("h-1", aisha.id, "10:00", "11:00", ""), holdLabel: null }];
    expect(holdsFor(aisha.id, DAY, blocks)[0].label).toBe("Hold");
  });

  it("buildDay lists holds apart from bookings, and free time still covers them", () => {
    const blocks = [hold("h-1", aisha.id, "10:00", "11:00", "Acme pitch")];
    const day = buildDay(aisha, DAY, blocks, unavailability, tasks, []);
    expect(day.holds).toHaveLength(1);
    expect(day.holds[0]).toMatchObject({ kind: "hold", holdId: "h-1", label: "Acme pitch" });
    expect(day.blocks).toHaveLength(0);
    expect(day.items.some((i) => i.kind === "hold")).toBe(false);
    // The 10:00–11:00 window is still free.
    expect(day.free.some((f) => f.startMin <= 600 && f.endMin >= 660)).toBe(true);
  });

  it("overlapping holds are both listed", () => {
    const blocks = [
      hold("h-1", aisha.id, "10:00", "11:00", "First"),
      hold("h-2", aisha.id, "10:30", "11:30", "Second"),
    ];
    const day = buildDay(aisha, DAY, blocks, unavailability, tasks, []);
    expect(day.holds.map((h) => h.label)).toEqual(["First", "Second"]);
  });

  it("Find a time still offers a slot over a hold, and names the hold", () => {
    const blocks = [hold("h-1", aisha.id, "10:00", "11:00", "Acme pitch")];
    const input = {
      people,
      personIds: [aisha.id],
      holidayKeys: new Set<string>(),
      busyFor: (pid: string, key: string) => busyFor(pid, key, blocks, unavailability, tasks),
      fromMs: Date.parse(wallToISO(DAY, "10:00")),
      untilMs: Date.parse(wallToISO(DAY, "12:00")),
      durationMs: 60 * 60_000,
    };
    const marked = findSlots({ ...input, holdsFor: (pid, key) => holdsFor(pid, key, blocks) });
    expect(marked[0]).toMatchObject({ personId: aisha.id, overHold: "Acme pitch" });
    const plain = findSlots(input);
    expect(plain[0].overHold).toBeUndefined();
  });
});
