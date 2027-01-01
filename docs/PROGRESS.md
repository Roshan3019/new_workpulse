# Progress

Last updated: 2026-12-31 (after PR #7, merge `7d986a6` on `main`).

## At a glance

| Phase / feature | Status | On `main` | Production database |
| --- | --- | --- | --- |
| Phase 1 — Prototype | Built, verified; awaiting approval | Yes | n/a |
| Phase 2 — Database, login, people | Complete; approved | Yes | Migrations 1–6 applied (`phase2_*`) |
| Phase 3 — Scheduling on live data | Built, verified; awaiting approval | Yes | Applied (`phase3_scheduling`) |
| Phase 4 — Daily work | Complete; approved | Yes | Applied (`phase4_daily_work`) |
| Phase 5 — Reminders | Complete; approved | Yes | Applied; sender deployed, cron scheduled |
| Redesign Steps 1–5 | Built; Step 5 verified on sample data only | Yes (PR #6, PR #7) | n/a |
| Feature 1 — Find a time | Built; awaiting approval | Yes | n/a |
| Feature 2 — Holds (pencil-in) | Built; verified by tests, not yet on live data | Yes (PR #7) | Applied (`20261231154114_holds`) |

Open items are listed at the end of this file.

## Repository map

- `app/` — routes: `/login`, `/today`, `/calendar`, `/tasks`, `/my-day`, `/people`, `/settings`, `/reminders`, and `/api/whatsapp/webhook` (behind a flag).
- `lib/rules.ts` — pure scheduling core: free time, busy time, holidays, `findSlots`, `holdsFor`. `lib/strings.ts` holds all UI text.
- `features/` — `assign` (Assign panel, Find a time), `holds` (hold dialog), `today`, `calendar`, `tasks`, `people`, `approvals`, `notifications`, `schedule`.
- `supabase/migrations/` — 10 migrations, in order: phase 2 (six), phase 3, phase 4, phase 5, holds.
- `supabase/functions/send-reminders/` — edge function that sends queued reminders (email; WhatsApp behind `WHATSAPP_ENABLED`).
- `supabase/tests/` — database suites: `rls_isolation`, `phase2_flows`, `phase3_scheduling`, `phase4_daily_work`, `phase5_reminders`, `holds`. Each runs in a rolled-back transaction.
- `tests/` — 9 unit test files, 102 tests.
- `e2e/` — Playwright smoke test and the daily-work flow (skipped without sign-in secrets).

## Phase 1 — Prototype (in review)

Status: built and verified; awaiting approval before Phase 2 (Phase 2 has since been approved).

- Project scaffold: Next.js 15, React 19, Tailwind 3, Radix, Vitest, Playwright config, CI workflow (typecheck → lint → test → build).
- Theme: DayBoard palette, Figtree, 12px radius, light shadows; shared primitives (Button, Badge, Avatar, AvatarStack).
- App shell: desktop sidebar / mobile bottom bar. Admin navigation is Today, Calendar, Tasks; People and Settings are in the profile menu. Member navigation is My Day and My calendar.
- Sample data ("Cinegem Studio") is used only in sample mode (`?sample=1`). It is not used for live data.

## Phase 2 — Database, login, people (complete)

- Supabase project **DayBoard** (`aonldoigthreotjydomx`, ap-south-1). Migrations 1–6 applied: identity and tenants, tasks, membership hardening, invite preview, realtime and demo studio, flows (approval guards, status rules, join requests).
- Login (sign in, sign up, Google when enabled), workspace provider and gate, onboarding (create studio, accept invite, join by code → waits for admin approval).
- Leave and busy time: members file them as pending; admins approve or reject on Today. Only approved entries reduce free time.
- Members change task status only. Task details are admin-only, enforced in the database.
- Member route guard: Today, Tasks, People, Settings redirect members to My Day.
- Live updates: the app subscribes to studio changes and reloads quietly.
- Verified: `rls_isolation.sql` and `phase2_flows.sql` pass.

## Phase 3 — Scheduling on live data (built, awaiting approval)

- Database (`20261229124007_phase3_scheduling`): no-overlap exclusion constraint per person on `work_blocks`; atomic RPCs `create_task_scheduled`, `set_task_schedule`, `clear_task_schedule`; clash messages in plain words; blocks refused over approved leave or busy time; approving leave refused over scheduled work.
- Time rules: absolute instants, half-open `[start, end)`, IST day boundaries, midnight-crossing blocks clipped for display only.
- Assign picks several people (free-first, conflicts in plain words); Task panel schedule tab can book, move, and cancel.
- Verified: 49 unit tests at the time; `phase3_scheduling.sql` passes.
- Data cleanup: two overlapping demo blocks for one person removed (25 → 24 blocks).

## Phase 4 — Daily work (complete, approved; PR #3)

- Notifications, member review flow (members send work for review), leave clash warning for admins.
- Database: `20261230100000_phase4_daily_work`, including `leave_clashes`. Verified: `phase4_daily_work.sql` passes.
- Manual E2E workflow for the daily-work flow (needs secrets); the check reads the database for the saved status.

## Phase 5 — Reminders (complete, approved; PR #5)

- Outbox table and `enqueue_due_reminders`; reminders are rebuilt when a schedule changes.
- Sender: edge function `send-reminders` is active in production (deployed, `verify_jwt` off, checks its own secret header). A cron job (`send-reminders`, every 5 minutes) is scheduled, and its secret is in Vault.
- Kill switch: the sender sends nothing unless `REMINDER_SENDING` is set to "true".
- Secrets set in production (names only): `RESEND_API_KEY`, `REMINDER_CRON_SECRET`, `REMINDER_FROM`, `REMINDER_SENDING`, plus the Supabase-provided keys. `WHATSAPP_ENABLED` is not set, so WhatsApp is off.
- Verified: `phase5_reminders.sql` passes; `reminders.test.ts` unit tests pass.
- Not verified here: an end-to-end email to a real inbox. The sender's setup steps are in `supabase/functions/send-reminders/SETUP.md`, which still says "not run yet"; that note is out of date.

## Redesign (branch `arena/ea4daccd-new-workpulse`, merged via PR #6 and PR #7)

- **Step 1 (done):** deactivated members are excluded from Today, Calendar, the Assign panel, and Tasks filters; their history is kept. Today uses one shared time axis with an hour header, and time outside working hours is shaded.
- **Step 2 (built):** Today is a filter row (Free now, Working now, Overdue), a "Needs your action" line only when something needs action, then one list of people on a shared timeline (text-only rows on phones). Navigation uses Lucide icons. Insight charts were removed in this step and later restored below the people list, per client request (`8337bb0`).
- **Step 3 (built):** Calendar keeps the month grid and the desktop day timeline; phones get one list per person. Tasks has four status tabs that fit 360px and an Overdue section shown only when it has tasks. My Day has one hero task with one primary action. The Assign panel is full screen on phones with a fixed footer.
- **Step 4 (built):** People, Settings, login, and shared design tokens reworked to the redesign.
- **Step 5 (accessibility; verified on sample data only):**
  - Accessible names match the visible text (task bars, Tasks rows, calendar day cells, profile button).
  - Avatar initials pick white or ink text for contrast.
  - Focus returns to the opener when the Assign panel closes, and Tab stays inside the Assign panel and hold dialog.
  - Tasks rows no longer use dot-joined metadata; overdue is visible text.
  - A space separates a bar's label from its time.
  - Audit (sample data, axe-core, 360px and 1366px, zero and fifty people): no violations on Today, Calendar, Tasks, or My Day. No horizontal overflow at 360px.
  - Not verified: Settings and People (they need a signed-in session); any live data.

## Feature 1 — Find a time (built, awaiting approval)

- Assign panel, When step: pick the hours, optionally one person, then "Find a time". It lists up to 3 earliest continuous free slots, one per free gap (pure `findSlots` in `lib/rules.ts`).
- Search runs from now to the end of the due date, or 14 days without one. Picking a slot only fills person, date, and times; the user still confirms.
- Tests: `tests/find-slots.test.ts` (16 tests).

## Feature 2 — Holds / pencil-in (built, verified by tests; on `main`)

- A hold is a `work_blocks` row with `is_hold = true`, a label, and no task. It is never busy: it does not block bookings, Free now, or Find a time (which marks the slot "over a hold").
- Admins place, confirm, and release holds. Members cannot see holds (RLS).
- Confirming a hold creates a task at the same time through the normal scheduling path, so clash checks, activity, and the assigned reminder all run as usual. Holds send no reminders.
- Holds show as dashed bars on Today and Calendar, and as a dashed outline in the day list on phones.
- Database: `20261231154114_holds.sql` applied to production on 2026-12-31. Production had no holds at the time (0 rows).
- Verified: `holds.sql` passes in PGlite (run before the file rename; the SQL is unchanged). `tests/holds.test.ts` passes. The browser check at 1366px used a temporary sample hold.
- Not verified: the member-cannot-see-holds check in the browser, and holds on live data.

## Verification

| Gate | Result | When |
| --- | --- | --- |
| Typecheck (`tsc --noEmit`) | Pass | Merged tree before PR #7 |
| Lint (`eslint --max-warnings=0`) | Pass | Merged tree before PR #7 |
| Unit tests (`vitest run`) | 102 / 102 pass | 2026-12-31, on `main` |
| `next build` | Pass | Branch, with font stub (stub reverted) |
| Database suites (PGlite, run against migrations in order) | Pass, all six | Before the holds rename |
| Accessibility audit (axe-core) | No violations on main screens, sample data | Step 5 |

## Deployment

- Vercel project **dayboard** (team: Roshan's Projects), production URL https://dayboard-liart.vercel.app.
- The GitHub repo is connected: production deploys from `main`, and pull requests get preview deployments.
- Production deployment of `7d986a6` (PR #7) started on 2026-12-31 and was still building at the last check. Not yet confirmed live.

## Open items

- **Live verification:** Step 5 and holds have not been checked on the live app or with real data. Settings and People need a signed-in session.
- **Reminder sender:** confirm `REMINDER_FROM` uses a verified sending domain before real reminders go out. Update `SETUP.md` to reflect what has been run.
- **Sandbox access:** the development sandbox cannot reach the Supabase project or the Vercel deployments. Browser checks against live data need that access or a run on a developer machine.
- **Approvals:** Phases 1 and 3 and Features 1 and 2 still need the client's approval to be recorded here. Phases 2, 4 and 5 are approved.

## Change log (recent)

- 2026-12-31 — PR #7 merged: holds (database and client), Find a time, Today card redesign, 390px task-label fix, Step 5 accessibility. Hold migration applied to production.
- 2026-12-31 — PR #6 merged: redesign (Today, Calendar, Tasks, My Day, People, Settings, login).
- 2026-12-31 — PR #5 merged: Phase 5 reminders.
- 2026-12-30 — PR #3 merged: Phase 4 daily work. PR #4 merged: daily-work E2E test.
- 2026-12-30 — PR #2 merged: Phase 3 scheduling.
- 2026-12-28 — PR #1 merged: Phase 1 prototype and Phase 2 (Supabase, live data, flows).
