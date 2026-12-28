# Progress

## Phase 1 — Prototype (in review)

Status: **built and verified; awaiting client approval before Phase 2.**

### Done
- Project scaffold: Next.js 15 + React 19 + Tailwind 3 + Radix, Vitest, Playwright config, CI workflow (typecheck → lint → test → build).
- Theme: exact DayBoard palette, Figtree, 12px radius, light shadows; shared primitives (Button, Badge with word+colour, Avatar/AvatarStack).
- App shell: desktop slim sidebar / mobile bottom bar; admin nav = Today, Calendar, Tasks; People + Settings in profile menu; member nav = My Day, My calendar.
- **Today** (`/today`): Free now / Working now / Overdue counts, "Needs your action" line only when needed, one card per person (free first) with Now row, remaining blocks, and free slots with an Assign button prefilled to that person and time.
- **Calendar** (`/calendar`): month grid (avatar stacks on desktop, colour dots on phone, holiday marker), day detail with person/team filters, work blocks + free slots per person, "Assign on this date".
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
- `npm run test` — pass (17 tests: rules + day builder)
- `npm run build` — pass

### Sample data
Invented "Cinegem Studio": 8 people, 3 teams (Edit/Design/Motion), 5 clients, 10 tasks across all statuses, 12 work blocks, approved leave + busy entries, 3 holidays — anchored to today so it always looks alive. No database; nothing persists across reloads.

### Acceptance check (client click-through)
1. Find who is free → Today (free people first, exact free ranges).
2. Assign a task → any free slot's Assign button (or the primary button) → What/When/Who → Create.
3. Open a date → Calendar grid → day detail.

### Remaining for Phase 2 (not started — needs approval)
Database (Supabase Postgres + RLS), auth, real data layer replacing `lib/sample-data.ts`, migrations, and wiring mutations (create task/block, approve leave, done/review flows).

### Phase log
- Phase 1: prototype built, verified, preview deployed — awaiting approval.
