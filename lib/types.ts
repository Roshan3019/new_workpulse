export type Role = "owner" | "admin" | "member";
export type TaskStatus = "pending" | "in_progress" | "in_review" | "done";
export type Priority = "normal" | "urgent";
export type ApprovalState = "pending" | "approved" | "rejected";

export interface Person {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
  teamIds: string[];
  workingDays: number[]; // 0=Sunday..6=Saturday
  workStart: string; // "10:00" local
  workEnd: string; // "19:00" local
  color: string; // avatar hue
  membershipId?: string; // needed to change team membership
}

export interface Team { id: string; name: string; }
export interface Client { id: string; name: string; color: string; }

export interface Task {
  id: string;
  title: string;
  clientId: string | null;
  notes: string;
  status: TaskStatus;
  priority: Priority;
  needsReview: boolean;
  dueAt: string | null; // ISO
  assigneeIds: string[];
  teamId: string | null;
  createdBy: string;
  updatedAt: string;
}

export interface WorkBlock {
  id: string;
  /** Null for a hold, which has no task until it is confirmed. */
  taskId: string | null;
  personId: string;
  startsAt: string; // ISO
  endsAt: string; // ISO
  /** A hold (pencil-in): tentative, shown dashed, never busy. Only admins can see holds. */
  isHold: boolean;
  holdLabel: string | null;
}

export interface Unavailability {
  id: string;
  personId: string;
  kind: "leave" | "busy";
  startsAt: string;
  endsAt: string;
  approval: ApprovalState;
  note: string;
}

export interface Holiday { id: string; date: string; name: string; } // date: YYYY-MM-DD local

export interface TaskComment { id: string; taskId: string; authorId: string; body: string; createdAt: string; }
export interface TaskLink { id: string; taskId: string; label: string; url: string; }
export interface TaskActivity { id: string; taskId: string; text: string; createdAt: string; }

export interface FreeInterval { startsAt: string; endsAt: string; }
export interface DayEntry {
  person: Person;
  blocks: WorkBlock[];
  free: FreeInterval[];
  unavailability: Unavailability[];
  isHoliday: boolean;
  isWorkingDay: boolean;
  leaveAllDay: boolean;
}
