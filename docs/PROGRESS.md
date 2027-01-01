# Progress

## Phase 1 — Prototype (in review)

Status: **built, verified, and deployed to Vercel for client review; awaiting approval before Phase 2.**

### Done
- Project scaffold: Next.js 15 + React 19 + Tailwind 3 + Radix, Vitest, Playwright config, CI workflow (typecheck → lint → test → build).
- Theme: exact DayBoard palette, Figtree, 12px radius, light shadows; shared primitives (Button, Badge with word+colour, Avatar/AvatarStack).
- App shell: desktop slim sidebar / mobile bottom bar; admin nav = Today, Calendar, Tasks; People + Settings in profile menu; member nav = My Day, My calendar.
- **Today** (`/today`): Free now / Working now / Overdue counts, "Needs your action" line only when needed, one card per person (free first) with Now row, remaining blocks, and free slots with an Assign button prefilled to that person and time.
- **Calendar** (`/calendar`): month grid (avatar stacks on desktop, colour dots on phone, holiday marker) plus a selected-day **horizontal Gantt timeline** — one row per person, tasks as bars at their real start/end times (click a bar to open the task), free time in green with real ranges, busy/leave hatched, a "now" line on today, person/team filters, and "Assign on this date".
- **Tasks** (`/tasks`): status tabs with counts (Overdue first), search + person + client filters, task cards; click opens the side panel (Notes / Schedule / Comments / File links / History tabs).
- **Assign panel** (3 steps: What → When → Who): modal on desktop / bottom sheet on phone; quick fields first, optional details collapsed; 15-minute time steps; "Schedule later"; people ranked free-first for the exact window with plain-word conflicts.
- **My Day** (`/my-day`): member mobile-first view — current task, next up, my tasks; I'm busy / Request leave actions.
- People + Settings placeholders (profile menu).
- Pure scheduling rules in `lib/rules.ts` (free time = working hours − blocks − approved leave − busy − holidays; overdue calculated, never stored) with unit tests.
- All UI text centralised in `lib/strings.ts`.

### Preview
Live preview is running (production build served on port 3000). Note: screenshots could not be captured inside the dev sandbox because browser downloads (Playwright CDN / Electron / apt) are blocked there — please use the live preview (resize to phone width for the mobile layout) for the visual check.

### Verified
- `npm run typecheck` — pass
- `npm run lint` — pass (0 errors, 0 warnings)
- `npm run test` — pass (24 tests: rules + day builder + Gantt layout + Today insights)
- `npm run build` — pass

### Sample data
Invented "Cinegem Studio": 8 people, 3 teams (Edit/Design/Motion), 5 clients, 10 tasks across all statuses, 12 work blocks, approved leave + busy entries, 3 holidays — anchored to today so it always looks alive. No database; nothing persists across reloads.

### Acceptance check (client click-through)
1. Find who is free → Today (free people first, exact free ranges).
2. Assign a task → any free slot's Assign button (or the primary button) → What/When/Who → Create.
3. Open a date → Calendar grid → day detail.

### Deployment
- Vercel project **dayboard** (team: Roshan's Projects), production URL https://dayboard-liart.vercel.app (also dayboard-roshan-s-projects-7d15.vercel.app), deployed from commit `9dc161e` on `arena/f4a14d18-new-workpulse`. Verified live (Calendar Gantt + Today serve correctly).
- One manual step remains for the owner: connect the GitHub repo in the Vercel project (Settings → Git → Connect Repository → `Roshan3019/new_workpulse`) so future pushes auto-deploy (branch previews; production from `main`). The Vercel GitHub App needs access to this repo first.

### Change log
- Client-requested redesign of Today: replaced text-heavy rows with visuals — KPI cards with avatar stacks, "free people by hour" bar chart (with most-free insight line and current-hour highlight), "tasks by status" horizontal bars (overdue/review insight line), and per-person mini day timelines (task bars clickable, green free slots clickable to assign prefilled). Numbers are always shown as real counts; no percentages/utilisation. Unit tests added for the free-by-hour computation.
- Pre-Phase-2 change (client request): Calendar day view changed from vertical per-person lists to horizontal Gantt-style task bars. Unit tests added for the timeline layout maths (axis range, bar clipping/positioning); e2e smoke test now also asserts the timeline renders and a bar opens the task panel. Typecheck, lint, tests (21), and build re-verified.

### Phase 2 — Database, login, people (complete, pending approval)
Done and verified:
- Supabase project **DayBoard** (`aonldoigthreotjydomx`, ap-south-1). Migrations 1–4 applied: identity/tenants (studios, memberships, teams, clients, invites, join requests, holidays), tasks (tasks, work blocks, unavailability, comments, links, activity), membership hardening (admin-only membership writes, own-hours RPC, immutable email), invite preview RPC.
- RLS isolation test (`supabase/tests/rls_isolation.sql`) passes: no cross-studio access, members see only their own/assigned tasks, no self-promotion, leave filed as pending only, invites and join codes work.
- App: `/login` (sign in / sign up), workspace provider + gate, onboarding (create studio, accept emailed invite, join by studio code → waits for admin approval). Today, Calendar, Tasks, My Day, Gantt, person cards, Assign panel and Task panel read the live workspace. Assign creates tasks + work blocks; task comments and links persist. People (invites, join code, activate/deactivate) and Settings (studio hours, teams, clients, holidays) are real.
- Onboarding SQL path verified against the live project as an authenticated owner and member (rolled back).
- Unit tests: 28 passing (adds row-mapping tests).

Added since:
- Migration 5 (`phase2_realtime_demo`): realtime publication for studio tables (RLS still applies per subscriber), demo teammate accounts, and `create_demo_studio()` — a signed-in user with no studio gets a demo studio (7 active/inactive teammates, 10 tasks, 12 schedule blocks, leave, comments). Verified in a rolled-back transaction.
- Google sign-in button on `/login` (needs the Google provider enabled in Supabase; see README). Email sign-in still works.
- Live updates: the app subscribes to studio changes and reloads quietly (debounced); task panel refreshes comments and links.

Completed in this pass:
- Client field on Assign accepts typed names (suggests existing clients; a typed new name creates the client, reusing one with the same name).
- Migration 6 (`phase2_flows`): leave/busy approval guard (members cannot approve or change decisions), task detail guard (members can only change status), `list_join_requests` for admins, realtime for join requests. Verified in `supabase/tests/phase2_flows.sql` (rolled back).
- Leave and busy: members file from My Day as pending; admins approve or reject on Today; "My requests" shows the state. Only approved entries reduce free time.
- Status: My Day Start / Done / Send for review; task panel status control for admins and assignees; history entry on each change.
- Join requests: People → Join requests (approve with role and teams, or reject).
- Member route guard: Today, Tasks, People, Settings redirect members to My Day.
- Google sign-in redirect fixed (gate leaves /login for any signed-in user).
- Playwright smoke test signs in with `E2E_EMAIL`/`E2E_PASSWORD` and is skipped without them.

Remaining (owner / later):
- Connect the GitHub repo in Vercel for auto-deploys (manual).
- Sandbox Node sign-up still fails with `fetch failed`; browser sign-up works. Not blocking.

### Phase log
- Phase 1: prototype built, verified, preview deployed — awaiting approval.
- Phase 2: database, auth, live data, leave/status/join flows, and realtime complete; approved.
- Phase 3: scheduling integrity and live Assign/Today/Calendar/Tasks scheduling — built and verified; awaiting approval.

### Phase 3 — Scheduling on live data (built, awaiting approval)
Done:
- **Database** (`20261229124007_phase3_scheduling`): no-overlap exclusion constraint per person on `work_blocks` (`btree_gist`); atomic RPCs `create_task_scheduled`, `set_task_schedule`, `clear_task_schedule` (several assignees in one call; plain-word clash messages such as "Member A is working on Task One 10:00 AM–12:00 PM."); work blocks refused over approved leave or busy time; approving leave refused over scheduled work; members can only book themselves, on tasks they created or are on.
- **Demo data cleanup:** the two overlapping demo pairs for Mira Shah on 2026-12-28 and 2026-12-30 kept the earlier block; the later duplicate of each pair was removed (25 → 24 blocks).
- **Time rules** (`lib/rules.ts`): absolute epoch-ms spans, half-open `[start, end)`; midnight-crossing blocks are kept whole and clipped per day only for display; IST day = 00:00 to next 00:00 IST.
- **App:** Assign picks several people (free-first, conflicts in plain words, Create disabled until the booking is clear); Task panel schedule tab can book, move, and cancel; the old single-row insert path is gone.
- **Tests:** 49 unit tests (free time, overlaps, touching slots, holidays, non-working days, midnight crossings, IST date edges, two admins booking the same slot, ranking, overdue). SQL: `supabase/tests/phase3_scheduling.sql` (rolled back) covers two admins on one slot, touching slots, leave, raw overlapping insert, approval clash, member limits, move, cancel, and single-call create with no leftover task after a clash.

Verified: typecheck, lint, `npm test` (49 passing), build, and the SQL test against the live project.
Not verified: a browser click-through and mobile/desktop screenshots (browser downloads are blocked in the sandbox).

### Redesign (branch `arena/ea4daccd-new-workpulse`)
- Step 1 (done): deactivated members are excluded from Today, Calendar, the Assign panel and task assignee lists, with history kept; Today uses one shared time axis with an hour header and shades time outside each person's working hours.
- Step 2 (built, awaiting approval): Today is a filter row (Free now, Working now, Overdue), a "Needs your action" line only when there is something, then one flat list of people (64px desktop rows on a shared timeline; text-only rows on phones). Insight charts removed. Navigation uses Lucide Settings and List icons. Verified at 1366×768 and 390×844 with sample data; not yet checked against live data.
- Step 3 (built, awaiting approval): Calendar keeps the month and desktop day timeline; phones get one list per person instead of the sideways timeline; the date heading and "Assign on this date" stay together. Tasks has four status tabs that fit 360px, an Overdue section shown only when it has tasks, and plain rows with no repeated status badge. My Day has one hero task (current, else next) with one primary action; "I'm busy" and "Request leave" stay secondary. The Assign panel is full screen on phones with its footer fixed.
- Feature 1 "Find a time" (built, awaiting approval): Assign panel When step. Pick hours, optionally one person, then "Find a time" lists up to 3 earliest continuous free slots (pure `findSlots` in `lib/rules.ts`). Search runs from now to the end of the due date, or 14 days without one. Picking a slot only fills person, date and times. Unit tests in `tests/find-slots.test.ts`. Not yet done: holds (Feature 2).

## Premium UI pass (`skills/premium-ui/SKILL.md`, branch `arena/233d90fe-new-workpulse`)

- **Step 1 — audit (approved):** `docs/design/audit.md` lists problems per screen with severity, measured from computed styles at 1366px and 390px. Before screenshots in `docs/screenshots/before-design-pass/` (Today, Calendar, Tasks, People, Settings, My Day, Login, Assign drawer, profile menu, I'm busy). Headline findings: root font size 15px pushed every rem spacing value off the 8-point grid (11.25 / 7.5 / 3.75px, 41px buttons, 5.625px radii); six-plus type sizes including 13.68 / 12.16 / 11 and 7.6px avatar initials on Calendar; zero shadows and zero blur anywhere, so floating layers read as part of the page; controls disagreed between 36, 41, 44, 64 and 84px.
- **Step 2 — tokens + Today (built, awaiting approval):**
  - `tailwind.config.ts`: four-size type scale (title 28/36, heading 20/28, body 16/24, caption 13/16), control heights (40 desktop / 48 phone), glass shadows, legacy size aliases mapped onto the same four sizes so screens not yet migrated stay on the scale.
  - `app/globals.css`: 16px root (1 step = 4px, so 8/16/24/32/48/64 land on the grid), `.glass` / `.glass-text` (72% white, 16px blur, 1px `#E3E6EB`, one soft shadow, ≥92% text areas, solid fallback for no `backdrop-filter` and reduced transparency), `.ambient-light` (two static radial glows, blue 8% / green 5%, behind the app, never catches clicks).
  - Applied to the shared shell (glass sidebar, phone top and bottom bars, profile menu, name column no longer wraps), Today (filters, banner, person cards, charts), the approvals card and the Assign drawer; task panel, schedule editor, hold dialog and notifications popover moved onto the same tokens.
  - `AGENTS.md` design rules updated to the skill: 8-point grid, four sizes, glass only on floating layers, ambient light limits, keep-out list. No palette, font, layout, navigation, data or route change.
  - Measured after: Today uses exactly 28 / 20 / 16 / 13; controls 40px desktop and 48px phone; spacing only 4/8/16/24/32; radii 8/12; glass only on floating layers; contrast unchanged (secondary on glass 6.03, all pairs ≥ 5.3).
  - Screenshots: `docs/screenshots/step2-today/` (before/after, with and without glass and glow) and `docs/design/step2-today-report.md`.
  - Verified: typecheck, lint, 102 unit tests pass; build fails in the sandbox only on Google Fonts fetch (same as before this pass).
  - **Hotfix after the Vercel preview came back blank:** the ambient light was a fixed overlay div at `z-index: 0`, which painted over pages that live outside the app shell (login, gate, onboarding) because only the shell created a stacking context. The glow now lives on the page background (`body` `background-image` with `background-attachment: fixed`), so it can never sit above content on any screen; the overlay div is gone and login/gate/onboarding no longer paint an opaque `bg-bg` over it. Verified on login and all six signed-in screens at 1366px and 390px.
  - Next (Step 3, needs approval): Calendar, Tasks, My Day and the Assign drawer bodies.

### Step 3 — Calendar, Tasks, My Day, Assign drawer body (built, awaiting approval)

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
- **Next (Step 4, needs approval):** People and Settings, plus the task panel body (schedule editor, comments, links) so every screen is on the same tokens. Production build, live-data and keyboard-on-phone checks are still open.

### Step 4 — People, Settings, Task panel (built, awaiting approval)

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
