# DayBoard

DayBoard is a calm scheduling app for small creative studios. An owner or admin can see who is free at a glance, assign a task into a free slot, and open any date to check availability — without spreadsheets, chats, or complicated dashboards.

**Live app:** https://dayboard-liart.vercel.app (Vercel project `dayboard`, production from branch `main`; data is stored in the DayBoard Supabase project, sign in to use it).

**Phase 3 (current, awaiting approval):** scheduling on live data — several assignees per task, edit/move/cancel bookings, and a database rule that stops overlapping bookings. **Phase 2:** multi-user app on Supabase (login, studios, invites and join codes, people, live tasks and schedule, real-time updates). Phase 1 was the clickable prototype with sample data; its screens and rules are kept.


## Design system

Visual rules live in `skills/premium-ui/SKILL.md` and in the Design rules section of `AGENTS.md`: 8-point spacing grid, four type sizes (28/36, 20/28, 16/24, 13/16), layered glass on floating layers only, and a static ambient light layer. Tokens are in `tailwind.config.ts` and `app/globals.css`. A per-screen audit and before/after screenshots live in `docs/design/` and `docs/screenshots/`.

## Screens

Admin has exactly three main screens, plus People/Settings in the profile menu:

| Screen | Route | What it answers |
| --- | --- | --- |
| Today | `/today` | Visual dashboard: Free now / Working now / Overdue cards, "free people by hour" and "tasks by status" bar charts with a plain-words insight line, then each person as a mini day timeline (tap a green slot to assign, tap a task to open it). |
| Calendar | `/calendar` | Open any date (month grid), then see a horizontal day timeline: one row per person, tasks as Gantt-style bars at their real times, free time in green, busy/leave hatched. Clicking a bar opens the task. |
| Tasks | `/tasks` | Tasks by status (Overdue / Pending / In progress / In review / Done) with search and person/client filters. Click a task for notes, schedule, comments, links, history. |
| My Day | `/my-day` | Member view (mobile-first): what you're on now, what's next, your tasks. |
| People | `/people` | Placeholder list (profile menu). |
| Settings | `/settings` | Placeholder: working hours, teams, clients, holidays (profile menu). |

**Assign panel** (opens from any screen's primary button, or prefilled from a free slot on Today/Calendar): three steps — *What* (title, client, due date), *When* (date, hours/start/end in 15-minute steps, or "Schedule later"), *Who* (people ranked free-first for that exact window, with conflicts explained in plain words).

## Environment (Phase 2)
Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (publishable key only; never put the service-role key in the app). Without them the app shows a "not connected" message. Database schema lives in `supabase/migrations/`; RLS checks live in `supabase/tests/rls_isolation.sql`.

## Phase 2 flows

- **Leave and busy:** members file them from My Day as pending. Admins approve or reject on Today. Only approved leave and busy time reduce free time. Members cannot approve their own requests (database trigger).
- **Task status:** assignees and admins can set Pending, In progress, In review, or Done from My Day or the task panel. Done goes to In review first when the task needs review. Every change is written to the task's history.
- **Task details** (title, notes, client, priority, due date, assignees) are admin-only. A database trigger enforces this too.
- **Join requests:** people who join with the studio code appear under Join requests on People. Admins approve (choosing role and teams) or reject.
- **Admin screens** (Today, Tasks, People, Settings) redirect members to My Day. Calendar is shared; members see what their RLS allows.
- **Database checks:** `supabase/tests/rls_isolation.sql`, `supabase/tests/phase2_flows.sql`, and `supabase/tests/phase3_scheduling.sql` run inside a transaction that rolls back. Run them in the Supabase SQL editor.
- **E2E:** `e2e/smoke.spec.ts` signs in with `E2E_EMAIL` and `E2E_PASSWORD` (a real account on the DayBoard project) and is skipped when they are not set.

## Sign-in and demo data
- Email/password and **Continue with Google** both sign in on `/login`. Email sign-up is auto-confirmed.
- First sign-in shows onboarding: **Start with demo data** (creates a sample studio with you as owner), create a studio, accept an invite, or join by code.
- Live updates: changes to tasks, schedule blocks, leave, comments, teams and clients reach open screens without a refresh.
- **Google setup (owner, once):** in Google Cloud Console create an OAuth client (type Web application) with authorised redirect URI `https://aonldoigthreotjydomx.supabase.co/auth/v1/callback`. In the Supabase dashboard → Authentication → Sign In / Providers → Google, enable it and paste the client ID and secret. Keep the secret out of the repo and chat.

## Run it

```bash
npm install
npm run dev        # http://localhost:3000  → redirects to /today
```

## Verify

A phase is only done when all four pass:

```bash
npm run typecheck  # tsc --noEmit
npm run lint       # eslint .
npm run test       # vitest (pure scheduling rules + day builder)
npm run build      # next build
```

## Rules that shape the product

See [`AGENTS.md`](./AGENTS.md) — the full product/design ruleset (simplicity first, no percentages or capacity bars, real times instead of scores, one question per place, plain language). Please don't add features that break these rules without updating that file first.

## Not in Phase 1

Database/auth/RLS, email or WhatsApp notifications, billing, time tracking, reports/analytics, sync, recurring tasks, chat. Phase 2 adds the database (Supabase) behind the same screens and rules; see `.env.example` for the keys it will need.

## Data

Sample data is invented and anchored to "today" so the prototype always looks alive (`lib/sample-data.ts`). Times are stored as UTC ISO instants and displayed in the workspace timezone (default Asia/Kolkata). Overdue is always calculated, never stored.
