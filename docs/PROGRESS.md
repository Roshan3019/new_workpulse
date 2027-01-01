# Progress

Last updated: 2026-12-31 (after PR #7, merge `7d986a6` on `main`).

## At a glance

| Phase / feature | Status | On `main` | Production database |
| --- | --- | --- | --- |
| Phase 1 — Prototype | Complete; approved | Yes | n/a |
| Phase 2 — Database, login, people | Complete; approved | Yes | Migrations 1–6 applied (`phase2_*`) |
| Phase 3 — Scheduling on live data | Complete; approved | Yes | Applied (`phase3_scheduling`) |
| Phase 4 — Daily work | Complete; approved | Yes | Applied (`phase4_daily_work`) |
| Phase 5 — Reminders | Complete; approved | Yes | Applied; sender deployed, cron scheduled |
| Redesign Steps 1–5 | Built; Step 5 verified on sample data only | Yes (PR #6, PR #7) | n/a |
| Feature 1 — Find a time | Complete; approved | Yes | n/a |
| Feature 2 — Holds (pencil-in) | Complete; approved. Live-data browser checks not yet run | Yes (PR #7) | Applied (`20261231154114_holds`) |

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

## Phase 1 — Prototype (complete, approved)

Status: complete and approved.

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

## Phase 3 — Scheduling on live data (complete, approved)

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

## Feature 1 — Find a time (complete, approved)

- Assign panel, When step: pick the hours, optionally one person, then "Find a time". It lists up to 3 earliest continuous free slots, one per free gap (pure `findSlots` in `lib/rules.ts`).
- Search runs from now to the end of the due date, or 14 days without one. Picking a slot only fills person, date, and times; the user still confirms.
- Tests: `tests/find-slots.test.ts` (16 tests).

## Feature 2 — Holds / pencil-in (complete, approved; on `main`)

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

## Premium UI pass (complete; approved — `skills/premium-ui/SKILL.md`)

- **Step 1 — audit (approved):** `docs/design/audit.md` lists problems per screen with severity, measured from computed styles at 1366px and 390px. Before screenshots in `docs/screenshots/before-design-pass/` (Today, Calendar, Tasks, People, Settings, My Day, Login, Assign drawer, profile menu, I'm busy). Headline findings: root font size 15px pushed every rem spacing value off the 8-point grid (11.25 / 7.5 / 3.75px, 41px buttons, 5.625px radii); six-plus type sizes including 13.68 / 12.16 / 11 and 7.6px avatar initials on Calendar; zero shadows and zero blur anywhere, so floating layers read as part of the page; controls disagreed between 36, 41, 44, 64 and 84px.
- **Step 2 — tokens + Today:**
  - `tailwind.config.ts`: four-size type scale (title 28/36, heading 20/28, body 16/24, caption 13/16), control heights (40 desktop / 48 phone), glass shadows, legacy size aliases mapped onto the same four sizes so screens not yet migrated stay on the scale.
  - `app/globals.css`: 16px root (1 step = 4px, so 8/16/24/32/48/64 land on the grid), `.glass` / `.glass-text` (72% white, 16px blur, 1px `#E3E6EB`, one soft shadow, ≥92% text areas, solid fallback for no `backdrop-filter` and reduced transparency), `.ambient-light` (two static radial glows, blue 8% / green 5%, behind the app, never catches clicks).
  - Applied to the shared shell (glass sidebar, phone top and bottom bars, profile menu, name column no longer wraps), Today (filters, banner, person cards, charts), the approvals card and the Assign drawer; task panel, schedule editor, hold dialog and notifications popover moved onto the same tokens.
  - `AGENTS.md` design rules updated to the skill: 8-point grid, four sizes, glass only on floating layers, ambient light limits, keep-out list. No palette, font, layout, navigation, data or route change.
  - Measured after: Today uses exactly 28 / 20 / 16 / 13; controls 40px desktop and 48px phone; spacing only 4/8/16/24/32; radii 8/12; glass only on floating layers; contrast unchanged (secondary on glass 6.03, all pairs ≥ 5.3).
  - Screenshots: `docs/screenshots/step2-today/` (before/after, with and without glass and glow) and `docs/design/step2-today-report.md`.
  - Verified: typecheck, lint, 102 unit tests pass; build fails in the sandbox only on Google Fonts fetch (same as before this pass).
  - **Hotfix after the Vercel preview came back blank:** the ambient light was a fixed overlay div at `z-index: 0`, which painted over pages that live outside the app shell (login, gate, onboarding) because only the shell created a stacking context. The glow now lives on the page background (`body` `background-image` with `background-attachment: fixed`), so it can never sit above content on any screen; the overlay div is gone and login/gate/onboarding no longer paint an opaque `bg-bg` over it. Verified on login and all six signed-in screens at 1366px and 390px.

### Step 3 — Calendar, Tasks, My Day, Assign drawer body

- **What changed (spacing, sizes, control heights, radii only — no palette, font, layout, navigation, data or route change):**
  - Calendar (`app/calendar/page.tsx`, `features/calendar/day-gantt.tsx`, `features/calendar/day-list.tsx`): month card and day card both `p-6`; month nav buttons became 40px/48px icon controls (`h-control w-control`, `max-md:w-12`); weekday header and date cells on the caption/body sizes (`gap-2` between cells, `min-h-16` day cells); filters are 40px/48px selects with `bg-surface`; Gantt went onto the 8-point rhythm (name column 192px, axis row 48px, person rows 64px, bars 48px tall instead of 36px, `192px` aligned to the `px-4` gutter), all labels `text-caption`, bars and legend chips `rounded-card` instead of `rounded-md`; the phone day list moved to `p-4`, `min-h-12` rows, 128px time column so "10 AM–7 PM" + "Free" fit a 360px screen.
  - Tasks (`app/tasks/page.tsx`): search + two filters 40px/48px (`bg-surface px-4`); tab row 48px phone / 40px desktop with no leftover 2px padding on desktop; overdue heading `text-body`; rows `min-h-14` (phone `min-h-16`), `gap-4`, `px-4 py-2`; client colour bar `rounded-card`.
  - My Day (`app/my-day/page.tsx`): page title on `text-title`, hero label `28px` (was `md:text-3xl` 30px — off scale), hero/request cards `p-6`, form controls 40px/48px, list rows `min-h-12`/`min-h-16`, section headings `mb-4`.
  - Assign drawer body (`features/assign/assign-panel.tsx`): body `py-6`, label spacing `mb-2`, inputs/segments 40px/48px, `Optional details` and `Find a time` cards `p-6`, slot buttons `min-h-12`, people rows `min-h-16` with `gap-4`, warning notes `px-4`.
  - Shared: `.touch-target` is now the skill's icon-control size (40px desktop / 48px phone, was 44px) — it is only used by icon-only buttons (task panel close, hold dialog close). Notification bell and profile button are 40px/48px controls. The sidebar "Sign out" link is a 40px/48px target and the shell's 12px/2px gaps are gone (they made the sidebar name wrap on Calendar).
- **Measured after (census on computed styles, `SHOT_MEASURE=1`):**
  - Type: only 28 / 20 / 16 / 13 on every screen. Calendar 1366 `16px:237, 13px:49, 20px:2, 28px:1`; Calendar 390 `16px:203, 13px:34, 20px:2, 28px:1`; Tasks 1366 `16px:74, 13px:42, 28px:1`; Tasks 390 `16px:69, 13px:42, 28px:1`; My Day 1366 `16px:31, 13px:9, 20px:2, 28px:1`; My Day 390 `16px:26, 13px:9, 20px:2, 28px:1`.
  - Controls: Calendar 1366 `button:40 x6, a:40 x5, select:40 x2` plus the 64px/68px date cells (grid cells, not controls); Calendar 390 `button:48 x6, select:48 x2, a:64 x3`; Tasks 1366 `button:40 x7, a:40 x5, select:40 x2, input:40 x1` plus 56px list rows; Tasks 390 `button:48 x3, input:48, select:48 x2, a:64 x3` plus 72/82px stacked rows; My Day 1366 `button:40 x5, a:40 x4`; My Day 390 `button:48 x5, a:64 x2`. No 16px or 24px controls left anywhere.
  - Spacing: **zero off-grid values** on all six screens (the 12px row padding on Tasks and the 2px gaps in the phone date-cell dots and tab labels were the last offenders). The stray `mTop:-1` / `mBottom:-1` readings turned out to be the hidden `sr-only` skip-link, which reports a 1x1 box, so the census now skips elements inside `.sr-only`.
  - Radii: only `0 / 8 (card) / 12 (panel) / 9999 (pills, avatars)` plus the 8px-top chart tab shape; no `rounded-md`.
- **Screenshots:** `docs/screenshots/step3-calendar-tasks-myday/` — after at 1366 and 390 for Calendar, Tasks, My Day; glow/no-glow, glass/no-glass and neither variants for each; full-page Calendar (so the day timeline is visible); Assign drawer steps What / When / Who at both widths. Before shots stay in `docs/screenshots/before-design-pass/`.
- **Verified:** typecheck, lint (0 warnings), 102 unit tests pass; build still fails in the sandbox only on the Google Fonts fetch.
- **Not verified:** live (non-demo) data, production build, and a keyboard pass on the 360px layout.
- **Review loop (Step 3):** scored 4 / 4 / 4 / 4 / 4 for hierarchy, spacing, type, contrast and phone layout. Contrast measured with glass and glow in place (lowest pair: `warn-fg` on `warn-bg` 5.37; secondary 6.13 on white, 5.77 on the page background). Keyboard walk on Calendar, Tasks and My Day at 1366: focus order sidebar → shell → page, every stop shows a 2px primary ring with a 2px offset, smallest stop 40px. 360px checked: no sideways scroll on Calendar (month + phone day list), Tasks and the Assign drawer. Round 1 fixes are listed in `docs/design/step3-report.md`; round 2 found nothing below 4.
- **Next steps:** production build, live-data check and a keyboard pass on a phone (all outside the sandbox).

### Step 4 — People, Settings, Task panel

- **What changed (spacing, type sizes, control heights, radii, and the task panel's glass surface — no palette, font, layout, navigation, data or route change):**
  - People (`app/people/page.tsx`): invite form fields, role segments and team chips 40px / 48px (were 41 / 44px); member rows `min-h-16` with `gap-4 px-4 py-4`; pending-invite rows `min-h-12` / `min-h-16`; join code on the same 48px height as the buttons beside it; headings on `text-body`; metadata on `text-caption`; empty state trimmed to `p-6`.
  - Join requests (`features/people/join-requests-card.tsx`): card `p-6`, request tiles `p-4` on 16px rhythm, role chips 40px (were 36px), team checkboxes 20px inside 40px labels.
  - Settings (`app/settings/page.tsx`): four cards `p-6`; studio name, day chips, time fields 40px / 48px; list rows on 16px padding; team member checkbox rows 48px; "Remove" and "Manage members" are real 40px / 48px targets; add rows flex so the button never wraps to 50px; inner list `space-y-1 rounded-card bg-bg p-2`.
  - Task panel (`features/tasks/task-panel.tsx`): now a glass drawer (92% text area) matching the Assign drawer and the skill's floating-layer list, with the title on `text-heading`, 40px status segments (were 32px), 40px tab chips that wrap instead of scrolling "File links" out of view, 48px comment/link fields, 64px list rhythm for links and history.
  - Schedule editor (`features/tasks/schedule-editor.tsx`): booked rows and people rows 64px with `gap-4`, date full width over a two-column start/end grid (the 3-column grid squeezed Start/End to 144px), warning note `px-4`.
- **Measured after:** People 1366 `16px:65, 13px:21, 20px:1, 28px:1`, controls `button:40 x9, a:40 x5`; People 390 `button:48 x9, a:64 x3`. Settings 1366 `16px:78, 13px:18, 20px:4, 28px:1`, controls `button:40 x19, input:40 x8`; Settings 390 `button:48 x19, input:48 x8`. Task panel (opened from Tasks) adds only 40px/48px controls and 20/16/13px type. **Zero off-grid spacing values on all four measurements**, radii only 0 / 8 / 12 / 9999. The harness now also lists every control taller than 48px by name, so a stray size cannot hide in a bucket.
- **Review loop:** scored 4 / 4 / 4 / 4 / 4. Keyboard walk on People and Settings: sidebar → shell → page, every stop shows a 2px primary ring with a 2px offset, smallest stop 40px. 360px checked on both screens with no sideways scroll. Round 1 fixes are listed in `docs/design/step4-report.md`.
- **Screenshots:** `docs/screenshots/step4-people-settings/` — People and Settings after at 1366 and 390, glow / no-glow / glass / no-glass / neither variants, 360px, the invite panel, Settings team members and the full Settings page, and the task panel on its notes, schedule and comments tabs at both widths.
- **Harness changes (scratch file, not committed):** named tall-control list in the census; click steps now match the exact label first, then the shortest containing label (so "Schedule" no longer opens a row labelled "Not scheduled").
- **Verified:** typecheck, lint, 102 unit tests pass.
- **Not verified:** live (non-demo) data, production build, keyboard-on-phone. Join requests and pending invites are empty in the demo snapshot, so those two lists were reviewed through the invite panel and the settings team editor instead.
- **Remaining after Step 4:** no screen is off the tokens any more. Left on the list: production build, live-data check, keyboard pass on a phone, and the login/onboarding screens (already on tokens from Step 2, not re-checked here).
- **Same pass, other surfaces on the tokens:** the screens outside the app shell were the last place still carrying pre-token styles, so they got the same treatment — `/login` (`text-title`, 40/48px fields, 16px rhythm, the mode-switch button is a real target), the workspace gate (`text-body`), onboarding (40/48px fields, 64px invite rows, 16px list rhythm), and the notification badge is now a 16px caption chip instead of 11px text. Re-shot `/login` at 1366 and 390: the form renders and the glow stays behind the card (the Step 2 blank-preview regression is still fixed).
- **Final sweep (before calling it done):** grepping every file for off-grid spacing and legacy size classes found five leftovers, all fixed — `app/reminders/page.tsx` (an admin-only screen never touched: 15px table text, 44px checkbox rows, 14px phone field, no title token), `features/holds/hold-dialog.tsx` (24px padding, 12px gaps, `text-lg` heading, 12px note padding), `features/notifications/notifications-bell.tsx` (12px popover padding, 4px row offsets, mark-all-read as a bare text link), three 6px form-label gaps on My Day, and one 12px-padded warning note in the Assign drawer. The grep now returns nothing outside 28 / 20 / 16 / 13 and the 8-point grid. Reminders re-measured: `16px:98, 13px:5, 20px:2, 28px:1`, 40/48px buttons, 64px checkbox rows (the 20px checkboxes are the input, not the target), zero off-grid values at both widths.

## Open items

- **Live verification:** Step 5 and holds have not been checked on the live app or with real data. Settings and People need a signed-in session. The Premium UI pass was tested end to end by the client on 2027-01-01 and is approved.
- **Reminder sender:** confirm `REMINDER_FROM` uses a verified sending domain before real reminders go out. Update `SETUP.md` to reflect what has been run.
- **Sandbox access:** the development sandbox cannot reach the Supabase project or the Vercel deployments. Browser checks against live data need that access or a run on a developer machine.
- **Approvals:** all phases (1–5) and Features 1 and 2 are approved.

## Change log (recent)

- 2027-01-01 — Premium UI pass merged: design tokens (four type sizes, 40/48px controls, 8-point grid, 8/12 radii), layered glass on floating layers only, ambient light moved to the page background after the blank-preview hotfix, and every screen — Today, Calendar, Tasks, My Day, the Assign and task drawers, People, Settings, Reminders, login and onboarding — moved onto the tokens. Client-tested and approved.
- 2026-12-31 — PR #7 merged: holds (database and client), Find a time, Today card redesign, 390px task-label fix, Step 5 accessibility. Hold migration applied to production.
- 2026-12-31 — PR #6 merged: redesign (Today, Calendar, Tasks, My Day, People, Settings, login).
- 2026-12-31 — PR #5 merged: Phase 5 reminders.
- 2026-12-30 — PR #3 merged: Phase 4 daily work. PR #4 merged: daily-work E2E test.
- 2026-12-30 — PR #2 merged: Phase 3 scheduling.
- 2026-12-28 — PR #1 merged: Phase 1 prototype and Phase 2 (Supabase, live data, flows).

## Open items

- **Live verification:** Step 5 and holds have not been checked on the live app or with real data. Settings and People need a signed-in session.
- **Reminder sender:** confirm `REMINDER_FROM` uses a verified sending domain before real reminders go out. Update `SETUP.md` to reflect what has been run.
- **Sandbox access:** the development sandbox cannot reach the Supabase project or the Vercel deployments. Browser checks against live data need that access or a run on a developer machine.
- **Approvals:** all phases (1–5) and Features 1 and 2 are approved.

## Change log (recent)

- 2026-12-31 — PR #7 merged: holds (database and client), Find a time, Today card redesign, 390px task-label fix, Step 5 accessibility. Hold migration applied to production.
- 2026-12-31 — PR #6 merged: redesign (Today, Calendar, Tasks, My Day, People, Settings, login).
- 2026-12-31 — PR #5 merged: Phase 5 reminders.
- 2026-12-30 — PR #3 merged: Phase 4 daily work. PR #4 merged: daily-work E2E test.
- 2026-12-30 — PR #2 merged: Phase 3 scheduling.
- 2026-12-28 — PR #1 merged: Phase 1 prototype and Phase 2 (Supabase, live data, flows).
