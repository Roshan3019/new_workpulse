import type { Client, Holiday, Person, Task, TaskActivity, TaskComment, TaskLink, Team, Unavailability, WorkBlock } from "./types";
import { addDays, addHours, addMinutes, format } from "date-fns";

function key(d: Date): string { return format(d, "yyyy-MM-dd"); }
// Build a "today" anchor so sample data always looks alive.
export const NOW = new Date();
const today = key(NOW);

function at(day: string, hhmm: string): Date {
  const [y, m, d] = day.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  return new Date(y, m - 1, d, h, mi, 0, 0);
}
function iso(d: Date): string { return d.toISOString(); }
function dayOffset(n: number): string { return key(addDays(new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate()), n)); }

export const teams: Team[] = [
  { id: "team-edit", name: "Edit" },
  { id: "team-design", name: "Design" },
  { id: "team-motion", name: "Motion" },
];

export const clients: Client[] = [
  { id: "client-aurelia", name: "Aurelia Jewels", color: "#B7791F" },
  { id: "client-kite", name: "Kite Foods", color: "#2F5BEA" },
  { id: "client-lumen", name: "Lumen Realty", color: "#0F7047" },
  { id: "client-monsoon", name: "Monsoon Films", color: "#7C3AED" },
  { id: "client-northwind", name: "Northwind Travel", color: "#C2410C" },
];

export const people: Person[] = [
  { id: "p-rohan", name: "Rohan Mehta", email: "rohan@cinegem.com", role: "owner", active: true, teamIds: ["team-edit"], workingDays: [1,2,3,4,5,6], workStart: "10:00", workEnd: "19:00", color: "#2F5BEA" },
  { id: "p-aisha", name: "Aisha Khan", email: "aisha@cinegem.com", role: "admin", active: true, teamIds: ["team-edit"], workingDays: [1,2,3,4,5,6], workStart: "10:00", workEnd: "19:00", color: "#7C3AED" },
  { id: "p-dev", name: "Dev Patel", email: "dev@cinegem.com", role: "member", active: true, teamIds: ["team-edit"], workingDays: [1,2,3,4,5,6], workStart: "10:00", workEnd: "19:00", color: "#0F7047" },
  { id: "p-sara", name: "Sara Fernandes", email: "sara@cinegem.com", role: "member", active: true, teamIds: ["team-design"], workingDays: [1,2,3,4,5], workStart: "11:00", workEnd: "20:00", color: "#C2410C" },
  { id: "p-arjun", name: "Arjun Nair", email: "arjun@cinegem.com", role: "member", active: true, teamIds: ["team-motion"], workingDays: [1,2,3,4,5,6], workStart: "09:00", workEnd: "18:00", color: "#B7791F" },
  { id: "p-mira", name: "Mira Shah", email: "mira@cinegem.com", role: "member", active: true, teamIds: ["team-design"], workingDays: [1,2,3,4,5], workStart: "10:00", workEnd: "18:00", color: "#DB2777" },
  { id: "p-vikram", name: "Vikram Rao", email: "vikram@cinegem.com", role: "member", active: true, teamIds: ["team-motion"], workingDays: [1,2,3,4,5,6], workStart: "12:00", workEnd: "21:00", color: "#0E7490" },
  { id: "p-neha", name: "Neha Iyer", email: "neha@cinegem.com", role: "member", active: false, teamIds: ["team-edit"], workingDays: [1,2,3,4,5], workStart: "10:00", workEnd: "18:00", color: "#4D7C0F" },
];

export const holidays: Holiday[] = [
  { id: "hol-1", date: dayOffset(9), name: "Christmas" },
  { id: "hol-2", date: dayOffset(15), name: "New Year's Day" },
  { id: "hol-3", date: dayOffset(2), name: "Studio Founder's Day" },
];

export const tasks: Task[] = [
  { id: "t-1", title: "Aurelia launch teaser edit", clientId: "client-aurelia", notes: "Trim to 30s. Client wants the pendant shot first.", status: "in_progress", priority: "urgent", needsReview: true, dueAt: iso(addHours(at(today, "18:00"), 0)), assigneeIds: ["p-aisha", "p-dev"], teamId: "team-edit", createdBy: "p-rohan", updatedAt: iso(NOW) },
  { id: "t-2", title: "Kite Foods hero banner", clientId: "client-kite", notes: "Two variants: 1200x628 and 1080x1080.", status: "in_progress", priority: "normal", needsReview: false, dueAt: iso(at(today, "17:00")), assigneeIds: ["p-sara"], teamId: "team-design", createdBy: "p-rohan", updatedAt: iso(NOW) },
  { id: "t-3", title: "Lumen Realty walkthrough motion", clientId: "client-lumen", notes: "2-minute walkthrough. Music to be added after client picks a track.", status: "pending", priority: "normal", needsReview: true, dueAt: iso(at(dayOffset(2), "18:00")), assigneeIds: ["p-arjun", "p-vikram"], teamId: "team-motion", createdBy: "p-aisha", updatedAt: iso(NOW) },
  { id: "t-4", title: "Monsoon Films poster concepts", clientId: "client-monsoon", notes: "Three directions. Present on Friday.", status: "in_review", priority: "normal", needsReview: true, dueAt: iso(at(dayOffset(1), "12:00")), assigneeIds: ["p-mira"], teamId: "team-design", createdBy: "p-rohan", updatedAt: iso(NOW) },
  { id: "t-5", title: "Northwind Travel reels batch", clientId: "client-northwind", notes: "Six reels from the shoot.", status: "pending", priority: "normal", needsReview: false, dueAt: null, assigneeIds: ["p-dev"], teamId: "team-edit", createdBy: "p-rohan", updatedAt: iso(NOW) },
  { id: "t-6", title: "Aurelia Diwali campaign retouch", clientId: "client-aurelia", notes: "Retouch 12 stills. Keep skin natural.", status: "done", priority: "normal", needsReview: false, dueAt: iso(at(dayOffset(-1), "18:00")), assigneeIds: ["p-mira"], teamId: "team-design", createdBy: "p-aisha", updatedAt: iso(NOW) },
  { id: "t-7", title: "Kite Foods packaging mockups", clientId: "client-kite", notes: "", status: "done", priority: "normal", needsReview: false, dueAt: iso(at(dayOffset(-2), "18:00")), assigneeIds: ["p-sara"], teamId: "team-design", createdBy: "p-rohan", updatedAt: iso(NOW) },
  { id: "t-8", title: "Studio showreel 2026", clientId: null, notes: "Pick 6 best pieces. 90s max.", status: "pending", priority: "normal", needsReview: false, dueAt: iso(at(dayOffset(6), "18:00")), assigneeIds: ["p-rohan"], teamId: null, createdBy: "p-rohan", updatedAt: iso(NOW) },
  { id: "t-9", title: "Lumen site plan illustration", clientId: "client-lumen", notes: "Match the brand teal.", status: "in_progress", priority: "normal", needsReview: false, dueAt: iso(at(dayOffset(3), "18:00")), assigneeIds: ["p-mira"], teamId: "team-design", createdBy: "p-aisha", updatedAt: iso(NOW) },
  { id: "t-10", title: "Monsoon short film color grade", clientId: "client-monsoon", notes: "", status: "pending", priority: "urgent", needsReview: false, dueAt: iso(at(dayOffset(1), "18:00")), assigneeIds: ["p-dev", "p-vikram"], teamId: "team-edit", createdBy: "p-rohan", updatedAt: iso(NOW) },
];

export const workBlocks: WorkBlock[] = [
  { id: "wb-1", taskId: "t-1", personId: "p-aisha", startsAt: iso(at(today, "10:00")), endsAt: iso(at(today, "12:30")) , isHold: false, holdLabel: null },
  { id: "wb-2", taskId: "t-1", personId: "p-dev", startsAt: iso(at(today, "13:00")), endsAt: iso(at(today, "16:00")) , isHold: false, holdLabel: null },
  { id: "wb-3", taskId: "t-2", personId: "p-sara", startsAt: iso(at(today, "11:00")), endsAt: iso(at(today, "14:00")) , isHold: false, holdLabel: null },
  { id: "wb-4", taskId: "t-9", personId: "p-mira", startsAt: iso(at(today, "10:00")), endsAt: iso(at(today, "13:00")) , isHold: false, holdLabel: null },
  { id: "wb-5", taskId: "t-3", personId: "p-arjun", startsAt: iso(at(dayOffset(1), "09:00")), endsAt: iso(at(dayOffset(1), "13:00")) , isHold: false, holdLabel: null },
  { id: "wb-6", taskId: "t-3", personId: "p-vikram", startsAt: iso(at(dayOffset(1), "12:00")), endsAt: iso(at(dayOffset(1), "17:00")) , isHold: false, holdLabel: null },
  { id: "wb-7", taskId: "t-4", personId: "p-mira", startsAt: iso(at(dayOffset(1), "14:00")), endsAt: iso(at(dayOffset(1), "17:00")) , isHold: false, holdLabel: null },
  { id: "wb-8", taskId: "t-10", personId: "p-vikram", startsAt: iso(at(dayOffset(1), "18:00")), endsAt: iso(at(dayOffset(1), "21:00")) , isHold: false, holdLabel: null },
  { id: "wb-9", taskId: "t-9", personId: "p-mira", startsAt: iso(at(dayOffset(2), "10:00")), endsAt: iso(at(dayOffset(2), "15:00")) , isHold: false, holdLabel: null },
  { id: "wb-10", taskId: "t-5", personId: "p-dev", startsAt: iso(at(dayOffset(2), "10:00")), endsAt: iso(at(dayOffset(2), "12:00")) , isHold: false, holdLabel: null },
  { id: "wb-11", taskId: "t-8", personId: "p-rohan", startsAt: iso(at(dayOffset(3), "11:00")), endsAt: iso(at(dayOffset(3), "14:00")) , isHold: false, holdLabel: null },
  { id: "wb-12", taskId: "t-6", personId: "p-mira", startsAt: iso(at(dayOffset(-1), "11:00")), endsAt: iso(at(dayOffset(-1), "16:00")) , isHold: false, holdLabel: null },
];

export const unavailability: Unavailability[] = [
  { id: "u-1", personId: "p-sara", kind: "leave", startsAt: iso(at(dayOffset(1), "00:00")), endsAt: iso(at(dayOffset(1), "23:59")), approval: "approved", note: "Personal day" },
  { id: "u-2", personId: "p-vikram", kind: "busy", startsAt: iso(at(today, "12:00")), endsAt: iso(at(today, "14:00")), approval: "approved", note: "Doctor's appointment" },
];

export const taskComments: TaskComment[] = [
  { id: "c-1", taskId: "t-4", authorId: "p-aisha", body: "Direction 2 is strongest. Let's refine the type hierarchy.", createdAt: iso(addMinutes(NOW, -90)) },
  { id: "c-2", taskId: "t-1", authorId: "p-dev", body: "Pendant shot is in. Waiting on the final music.", createdAt: iso(addMinutes(NOW, -30)) },
];

export const taskLinks: TaskLink[] = [
  { id: "l-1", taskId: "t-1", label: "Aurelia teaser v3 (Drive)", url: "https://example.com/aurelia-v3" },
  { id: "l-2", taskId: "t-2", label: "Kite brand kit (Figma)", url: "https://example.com/kite-kit" },
];

export const taskActivity: TaskActivity[] = [
  { id: "a-1", taskId: "t-1", text: "Rohan assigned Aisha and Dev", createdAt: iso(addMinutes(NOW, -600)) },
  { id: "a-2", taskId: "t-4", text: "Mira sent for review", createdAt: iso(addMinutes(NOW, -45)) },
  { id: "a-3", taskId: "t-6", text: "Mira marked Done", createdAt: iso(addMinutes(NOW, -1440)) },
];

export const sampleData = { teams, clients, people, holidays, tasks, workBlocks, unavailability, taskComments, taskLinks, taskActivity };
