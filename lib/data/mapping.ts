import type {
  Client,
  Holiday,
  Person,
  Role,
  Task,
  TaskActivity,
  TaskComment,
  TaskLink,
  Team,
  Unavailability,
  WorkBlock,
} from "@/lib/types";

/** Row shapes as returned by Supabase (columns from the Phase 2 migrations). */
export interface ProfileRow { id: string; display_name: string; email: string; color: string; }
export interface StudioRow {
  id: string; name: string; timezone: string; working_days: number[];
  work_start: string; work_end: string; join_code: string; created_by: string;
}
export interface MembershipRow {
  id: string; studio_id: string; user_id: string; role: Role;
  status: "active" | "pending" | "inactive";
  working_days: number[] | null; work_start: string | null; work_end: string | null;
}
export interface MembershipTeamRow { membership_id: string; team_id: string; }
export interface TeamRow { id: string; name: string; }
export interface ClientRow { id: string; name: string; color: string; }
export interface HolidayRow { id: string; date: string; name: string; }
export interface TaskRow {
  id: string; title: string; client_id: string | null; notes: string;
  status: Task["status"]; priority: Task["priority"]; needs_review: boolean;
  due_at: string | null; assignee_ids: string[]; team_id: string | null;
  created_by: string; updated_at: string;
}
export interface WorkBlockRow {
  id: string; task_id: string | null; person_id: string; starts_at: string; ends_at: string;
  is_hold: boolean; hold_label: string | null;
}
export interface UnavailabilityRow {
  id: string; person_id: string; kind: "leave" | "busy";
  starts_at: string; ends_at: string; approval: Unavailability["approval"]; note: string | null;
}
export interface TaskCommentRow { id: string; task_id: string; author_id: string; body: string; created_at: string; }
export interface TaskLinkRow { id: string; task_id: string; label: string; url: string; }
export interface TaskActivityRow { id: string; task_id: string; text: string; created_at: string; }

/** "10:00:00" -> "10:00"; null/undefined -> fallback. */
export function timeHHMM(value: string | null | undefined, fallback: string): string {
  if (!value) return fallback;
  return value.slice(0, 5);
}

export function mapStudio(row: StudioRow): StudioRow {
  return { ...row, work_start: timeHHMM(row.work_start, "10:00"), work_end: timeHHMM(row.work_end, "19:00") };
}

export function mapPeople(
  memberships: MembershipRow[],
  profilesById: Map<string, ProfileRow>,
  membershipTeams: MembershipTeamRow[],
  studio: Pick<StudioRow, "working_days" | "work_start" | "work_end">
): Person[] {
  const teamsByMembership = new Map<string, string[]>();
  for (const mt of membershipTeams) {
    const list = teamsByMembership.get(mt.membership_id) ?? [];
    list.push(mt.team_id);
    teamsByMembership.set(mt.membership_id, list);
  }
  return memberships
    .map((m) => {
      const profile = profilesById.get(m.user_id);
      return {
        id: m.user_id,
        name: profile?.display_name?.trim() || profile?.email || "Unknown",
        email: profile?.email ?? "",
        role: m.role,
        active: m.status === "active",
        membershipId: m.id,
        teamIds: teamsByMembership.get(m.id) ?? [],
        workingDays: m.working_days ?? studio.working_days,
        workStart: timeHHMM(m.work_start, timeHHMM(studio.work_start, "10:00")),
        workEnd: timeHHMM(m.work_end, timeHHMM(studio.work_end, "19:00")),
        color: profile?.color || "#2F5BEA",
      } satisfies Person;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
}

export const mapTeams = (rows: TeamRow[]): Team[] => rows.map((r) => ({ id: r.id, name: r.name }));
export const mapClients = (rows: ClientRow[]): Client[] => rows.map((r) => ({ id: r.id, name: r.name, color: r.color }));
export const mapHolidays = (rows: HolidayRow[]): Holiday[] => rows.map((r) => ({ id: r.id, date: r.date, name: r.name }));

export function mapTasks(rows: TaskRow[]): Task[] {
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    clientId: r.client_id,
    notes: r.notes ?? "",
    status: r.status,
    priority: r.priority,
    needsReview: r.needs_review,
    dueAt: r.due_at,
    assigneeIds: r.assignee_ids ?? [],
    teamId: r.team_id,
    createdBy: r.created_by,
    updatedAt: r.updated_at,
  }));
}

export const mapWorkBlocks = (rows: WorkBlockRow[]): WorkBlock[] =>
  rows.map((r) => ({
  id: r.id, taskId: r.task_id, personId: r.person_id, startsAt: r.starts_at, endsAt: r.ends_at,
  isHold: r.is_hold, holdLabel: r.hold_label,
}));

export const mapUnavailability = (rows: UnavailabilityRow[]): Unavailability[] =>
  rows.map((r) => ({
    id: r.id, personId: r.person_id, kind: r.kind,
    startsAt: r.starts_at, endsAt: r.ends_at, approval: r.approval, note: r.note ?? "",
  }));

export const mapComments = (rows: TaskCommentRow[]): TaskComment[] =>
  rows.map((r) => ({ id: r.id, taskId: r.task_id, authorId: r.author_id, body: r.body, createdAt: r.created_at }));

export const mapLinks = (rows: TaskLinkRow[]): TaskLink[] =>
  rows.map((r) => ({ id: r.id, taskId: r.task_id, label: r.label, url: r.url }));

export const mapActivity = (rows: TaskActivityRow[]): TaskActivity[] =>
  rows.map((r) => ({ id: r.id, taskId: r.task_id, text: r.text, createdAt: r.created_at }));
