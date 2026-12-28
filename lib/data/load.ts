import type { SupabaseClient } from "@supabase/supabase-js";
import type { Client, Holiday, Person, Role, Task, Team, Unavailability, WorkBlock } from "@/lib/types";
import {
  mapClients,
  mapHolidays,
  mapPeople,
  mapStudio,
  mapTasks,
  mapTeams,
  mapUnavailability,
  mapWorkBlocks,
  type ClientRow,
  type HolidayRow,
  type MembershipRow,
  type MembershipTeamRow,
  type ProfileRow,
  type StudioRow,
  type TaskRow,
  type TeamRow,
  type UnavailabilityRow,
  type WorkBlockRow,
} from "./mapping";

export interface WorkspaceData {
  studio: StudioRow;
  studioId: string;
  me: { userId: string; role: Role; personId: string };
  isAdmin: boolean;
  people: Person[];
  teams: Team[];
  clients: Client[];
  holidays: Holiday[];
  tasks: Task[];
  workBlocks: WorkBlock[];
  unavailability: Unavailability[];
}

export type LoadResult =
  | { kind: "needs_onboarding" }
  | { kind: "ready"; data: WorkspaceData };

/** Loads everything the app shows, for the first active studio the user belongs to. RLS does the scoping. */
export async function loadWorkspace(supabase: SupabaseClient, userId: string): Promise<LoadResult> {
  const mine = await supabase
    .from("memberships")
    .select("studio_id, role")
    .eq("user_id", userId)
    .eq("status", "active")
    .limit(1);
  if (mine.error) throw mine.error;
  const first = mine.data?.[0];
  if (!first) return { kind: "needs_onboarding" };
  const studioId: string = first.studio_id;

  const [studioRes, memberRes, teamRes, clientRes, holidayRes, taskRes, blockRes, unavRes] = await Promise.all([
    supabase.from("studios").select("*").eq("id", studioId).single(),
    supabase.from("memberships").select("*").eq("studio_id", studioId),
    supabase.from("teams").select("id, name").eq("studio_id", studioId).order("name"),
    supabase.from("clients").select("id, name, color").eq("studio_id", studioId).order("name"),
    supabase.from("holidays").select("id, date, name").eq("studio_id", studioId).order("date"),
    supabase.from("tasks").select("*").eq("studio_id", studioId),
    supabase.from("work_blocks").select("*").eq("studio_id", studioId),
    supabase.from("unavailability").select("*").eq("studio_id", studioId),
  ]);
  for (const r of [studioRes, memberRes, teamRes, clientRes, holidayRes, taskRes, blockRes, unavRes]) {
    if (r.error) throw r.error;
  }

  const memberships = (memberRes.data ?? []) as MembershipRow[];
  const userIds = memberships.map((m) => m.user_id);
  const membershipIds = memberships.map((m) => m.id);
  const [profileRes, mtRes] = await Promise.all([
    supabase.from("profiles").select("id, display_name, email, color").in("id", userIds),
    membershipIds.length
      ? supabase.from("membership_teams").select("membership_id, team_id").in("membership_id", membershipIds)
      : Promise.resolve({ data: [] as MembershipTeamRow[], error: null }),
  ]);
  if (profileRes.error) throw profileRes.error;
  if (mtRes.error) throw mtRes.error;

  const studio = mapStudio(studioRes.data as StudioRow);
  const profiles = new Map((profileRes.data as ProfileRow[]).map((p) => [p.id, p]));
  const people = mapPeople(memberships, profiles, (mtRes.data ?? []) as MembershipTeamRow[], studio);
  const me = memberships.find((m) => m.user_id === userId);
  if (!me) return { kind: "needs_onboarding" };

  return {
    kind: "ready",
    data: {
      studio,
      studioId,
      me: { userId, role: me.role, personId: userId },
      isAdmin: me.role === "owner" || me.role === "admin",
      people,
      teams: mapTeams(teamRes.data as TeamRow[]),
      clients: mapClients(clientRes.data as ClientRow[]),
      holidays: mapHolidays(holidayRes.data as HolidayRow[]),
      tasks: mapTasks(taskRes.data as TaskRow[]),
      workBlocks: mapWorkBlocks(blockRes.data as WorkBlockRow[]),
      unavailability: mapUnavailability(unavRes.data as UnavailabilityRow[]),
    },
  };
}
