import { describe, expect, it } from "vitest";
import { mapPeople, mapTasks, timeHHMM } from "@/lib/data/mapping";

const studio = { working_days: [1, 2, 3, 4, 5], work_start: "10:00", work_end: "19:00" };

describe("timeHHMM", () => {
  it("trims seconds from Postgres time values and falls back when empty", () => {
    expect(timeHHMM("09:30:00", "10:00")).toBe("09:30");
    expect(timeHHMM(null, "10:00")).toBe("10:00");
  });
});

describe("mapPeople", () => {
  const profiles = new Map([
    ["u1", { id: "u1", display_name: "Asha", email: "asha@x.test", color: "#123456" }],
    ["u2", { id: "u2", display_name: "", email: "dev@x.test", color: "" }],
  ]);
  const memberships = [
    { id: "m1", studio_id: "s", user_id: "u1", role: "admin" as const, status: "active" as const, working_days: null, work_start: null, work_end: null },
    { id: "m2", studio_id: "s", user_id: "u2", role: "member" as const, status: "inactive" as const, working_days: [1, 3], work_start: "11:00:00", work_end: "18:00:00" },
  ];

  it("uses studio defaults when a membership has no overrides", () => {
    const [asha] = mapPeople(memberships, profiles, [{ membership_id: "m1", team_id: "t1" }], studio);
    expect(asha.name).toBe("Asha");
    expect(asha.active).toBe(true);
    expect(asha.workingDays).toEqual([1, 2, 3, 4, 5]);
    expect(asha.workStart).toBe("10:00");
    expect(asha.teamIds).toEqual(["t1"]);
  });

  it("applies per-person overrides and falls back to email for blank names", () => {
    const people = mapPeople(memberships, profiles, [], studio);
    const dev = people.find((p) => p.id === "u2")!;
    expect(dev.name).toBe("dev@x.test");
    expect(dev.active).toBe(false);
    expect(dev.workingDays).toEqual([1, 3]);
    expect(dev.workStart).toBe("11:00");
    expect(dev.workEnd).toBe("18:00");
    expect(dev.color).toBe("#2F5BEA");
  });
});

describe("mapTasks", () => {
  it("maps snake_case rows to Task fields and defaults empty assignees", () => {
    const [task] = mapTasks([
      {
        id: "t", title: "Cut", client_id: null, notes: "", status: "in_review", priority: "urgent",
        needs_review: true, due_at: null, assignee_ids: [], team_id: null, created_by: "u1", updated_at: "2026-12-28T00:00:00Z",
      },
    ]);
    expect(task.needsReview).toBe(true);
    expect(task.assigneeIds).toEqual([]);
    expect(task.clientId).toBeNull();
    expect(task.createdBy).toBe("u1");
  });
});
