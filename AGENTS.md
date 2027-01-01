# AGENTS.md — DayBoard product rules

These rules are the contract for every phase. If a feature idea conflicts with a rule here, the rule wins. Update this file only when the user explicitly agrees to change a rule.

## Simplicity rules (override feature ideas)

- **One question, one place.** Never show the same information in two widgets. If two screens/areas answer the same question, one of them is wrong — remove or merge it.
- **Admin has exactly 3 main screens:** Today, Calendar, Tasks. People and Settings live in the profile menu only.
- **One primary button per screen.** Everything else is secondary/ghost.
- **No percentages, capacity bars, utilisation scores, heatmaps, or hour-painting grids** — ever. Show **plain words and real times** ("Free 2:00–5:00 PM", "Working · Packaging mockups until 4:00 PM"). The one exception: the Calendar selected-day timeline shows horizontal bars only at a task's actual scheduled start/end times (free time labelled "Free" beside its real range). It is a schedule, not a capacity/utilisation view. Today's insight charts (free people by hour; tasks by status) follow the same rule: bars show real counts at real times, always labelled with the count in words/numbers — never percentages or utilisation scores. They sit below the people list.
- **Details only after a click.** Lists are scannable summaries; depth lives in the task side panel / day detail.
- **Every empty state says what to do next** ("Nothing scheduled. Use Assign to add work.").
- **Status always has a word, never colour alone.** Colour is decoration; the label carries meaning. Client/person colours only as a small bar or dot.
- **No emoji icons.** Use Lucide icons. All UI text lives in `lib/strings.ts` (one file) so screens can be translated later.

## Scheduling rules

- Times are stored as UTC ISO instants (`timestamptz` in Phase 2) and displayed in the workspace timezone (default **Asia/Kolkata**).
- Time picking is in **15-minute steps**.
- **Overdue is calculated, never stored** (past due + not done).
- **Free time = working hours − scheduled blocks − approved leave − busy − holidays.** Nothing else counts.
- **Find a time** (Assign panel, When step): suggests up to 3 earliest continuous free slots of the chosen length, across chosen or all schedulable people. It searches from now to the due date's end, or 14 days when there is no due date. It uses the same free-time rules as above, starts on 15-minute steps, and never joins two free gaps. Selecting a suggestion only fills person, date, and times; the user still confirms.
- **Hold (pencil-in)**: admins can keep a time for one person without booking it (Assign panel, Who step, "Pencil in as hold"). Holds show as a dashed outline on Today and Calendar, and only admins can see them (enforced by RLS). A hold is never busy: it does not block bookings, Free now, or Find a time, which marks a slot "over a hold" instead. Holds may overlap each other. Overlapping approved leave or a booking is refused. Confirming a hold creates a task with the same time; releasing removes the hold. Holds send no reminders.
- **One person cannot have two overlapping work blocks.** Conflicts are explained in plain words ("Sara is On leave …", "Dev is working on X 1:00–4:00 PM").
- In the Assign panel, people who are free for the exact requested window come first.
- Never cache across tenants (Phase 2 multi-tenancy).
- Leave and busy filed by members are **pending** until an admin approves them. Members never approve their own requests. Only approved entries reduce free time.
- Members change only task status. Task details (title, notes, client, priority, due date, assignees) are admin-only. Enforced in the database as well as the UI.
- Admin screens (Today, Tasks, People, Settings) redirect members to My Day.

## Design rules

- Palette (exact): background `#F7F8FA`, surface `#FFFFFF`, border `#E3E6EB`, text `#16181D`, secondary text `#5B6270`, primary `#2F5BEA` (white text), free `#0F7047` on `#E7F6EE`, warning `#8A5A00` on `#FFF3D6`, overdue `#B42318` on `#FDECEA`.
- Fonts: Plus Jakarta Sans (headings) and Inter (body). Body ≥16px, nothing below 13px.
- Spacing on an 8-point grid: 8, 16, 24, 32, 48, 64 (4px only inside small controls). Control heights 40px desktop, 48px phone. No arbitrary values such as `p-[13px]`.
- Type scale: exactly four sizes — title 28/36, heading 20/28, body 16/24, caption 13/16. Weights 400, 600, 700 (500 exists in Inter for quiet mid-weight labels). Tabular figures for times and counts.
- Radius 8px controls, 12px panels. Light shadows only.
- **Layered glass is allowed only where `skills/premium-ui/SKILL.md` describes it** — sidebar, phone top and bottom bars, drawer, dialogs, popovers, menus. Light: white at 72% opacity, 16px blur, 1px `#E3E6EB` border, one soft shadow; drawer/dialog text areas at ≥92% opacity; solid fallback without `backdrop-filter` and for reduced transparency. Never glass on person cards, task rows, tables, charts or form fields.
- **Ambient light**: one fixed, static layer behind the app — two very soft radial glows (accent blue ~8%, green ~5%) on `#F7F8FA` in opposite corners. No animation, never above content. If a user notices it before the content, it is too strong.
- Keep out: gradient text, neon glows, glass on content, emoji icons, decorative badges and dots, uppercase tracked labels, animation without feedback value.
- Desktop: slim left sidebar. Phone: bottom tab bar. Touch targets ≥44px.
- Accessibility: WCAG 2.1 AA, full keyboard support, visible focus rings, status never colour-alone.

## Scope discipline

- **One phase at a time.** Short plan → user approval → build → report → stop. Wait for approval between phases.
- **Phase 1 = design prototype only:** invented sample data, no database. Excluded: database, auth, RLS, email/WhatsApp, billing, time tracking, reports, sync, recurring tasks, chat.
- Never modify or copy screens from `github.com/Roshan3019/workpulse`; it is a feature reference only (its problem was complexity).
- A phase is done only when **typecheck, lint, tests, and build all pass**. Then report: what's done, what's verified, mobile + desktop screenshots, what's remaining — and stop for approval.
- Keep `README.md` and `docs/PROGRESS.md` current as work lands.
