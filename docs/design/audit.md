# Premium UI audit — DayBoard

Step 1 of the premium UI pass. Visual audit only: no code changed yet.
Rulebook: `skills/premium-ui/SKILL.md`. Screenshots: `docs/screenshots/before-design-pass/` (1366px + 390px).

## What the screens currently are

| Screen | One question it answers | One primary action |
|---|---|---|
| Today | Kiska abhi time free hai? | Assign task |
| Calendar | Kis din kya chal raha hai? | Assign task / Assign on this date |
| Tasks | Kya pending hai, kiska overdue hai? | Assign task |
| My Day | Mere aaj ka kya scene hai? | (none — two quiet actions) |
| People | Kaun active hai, kaun nahi? | Invite by email |
| Settings | Studio ke hours/teams/clients | Save (contextual) |
| Login | Sign in | Sign in |

Hierarchy is mostly honest: one primary button per screen, page title present. The problems are in the **ruler** (spacing and type) and in **missing surface language** (flat page, sharp floating layers).

## Measured baseline (computed styles, headless Chromium, 1366px / 390px)

- Root font size is **15px**, not 16px: `html { @apply text-sm; }` plus `fontSize.sm = 15px`. Every rem-based Tailwind spacing value therefore renders off-8: **`gap-3` → 11.25px, `gap-2` → 7.5px, `gap-1` → 3.75px, `px-3` → 11.25px, `p-4` → 15px**. Today alone shows 29 elements at `gap 11.25`, 27 at `7.5`, 14 at `3.75`, 14 at `px 15`.
- Radii are off-scale for the same reason: `rounded-md` → **5.625px**, `rounded-lg` → **7.5px**, `rounded` → **3.75px**.
- Type sizes in use on Today: 26, 18, 15, **13.68 (avatar initials)**, **12.16 (avatar initials)**, 13, plus `text-[11px]` in the time ruler and notification badge. The skill allows exactly four sizes: 28/36, 20/28, 16/24, 13/16.
- On Calendar the mini avatar initials render at **7.6px** (20px avatar × 0.38), which is unreadable and not a token.
- Control heights on desktop: **41px** buttons/selects/inputs (from `h-11` at 15px root = 41.25px), 44px `touch-target` buttons, 36px small buttons, and **16px-tall icon buttons** inside cards. Skill asks for 40 desktop / 48 phone, aligned to shared edges.
- Calendar weekday cells are buttons **64–65px tall** (`min-h` + padding); on Tasks (390px) tab buttons are **84px** and cards 51–65px.
- Shadows: **zero** elements on any screen have a shadow. Floating layers (sidebar, drawer, profile menu, bottom bar) are all flat `bg-surface` with a border.
- No `backdrop-filter` anywhere; the page is one flat `#F7F8FA` with no ambient light.
- Contrast is healthy everywhere (measured, WCAG AA): secondary `#5B6270` on bg 5.77, on surface 6.13; primary `#2F5BEA` with white 5.52; free 5.49, warn 5.37, overdue 5.75; primary on primary-soft 4.84. Nothing fails AA, so the pass must not lower these.

## Problems by screen and severity

Severity: **High** = breaks the skill rule or the hierarchy; **Medium** = visible polish gap; **Low** = nit.

### Shell (sidebar, mobile top bar, bottom bar, profile menu)

- **High** — Sidebar, mobile top bar, bottom bar and the profile menu are **not glass** and carry **no shadow**; they read as part of the page instead of floating above it (`components/app-shell.tsx` uses `bg-surface` + border only).
- **High** — Name column is too narrow on desktop: **"Aisha Khan" wraps to two lines** above "Sign out" at 1366px (sidebar `w-60`, avatar + bell + text in one row).
- **Medium** — Profile menu is a **plain card at 100% opacity** with 11.25px padding and 41px rows: on phone it visually merges with the page under it, no elevation, no blur.
- **Medium** — Active nav item background `bg-primary-soft` in the sidebar has 0 shadow and no left indicator; active state relies on colour alone.
- **Medium** — Mobile top bar and bottom bar: 14px top bar (56px = ok) but bottom bar 64px with 13px labels; icons 22px. Bars are flat, no blur, and content scrolls visibly behind nothing (opaque).
- **Low** — "D" logo mark is 32px in sidebar, 28px in top bar, radius 8px; the two bars do not share a size.

### Today

- **High** — Person cards stack a status row, an optional second row ("Free 12 PM–9 PM" / "No free time left today"), a 3-line timeline strip **and** an `Assign` button, with **no clear hierarchy between the title row and the meta**: name 15/500, badge 13/500, "2 overdue" 13/400, subtitle 13/400 — four items at nearly the same weight. Squint test: everything is one grey mass.
- **High** — Filter chips (`Free now 1`, `Working now 0`, `Overdue 6`) are 41px odd-height buttons; on 390px they **wrap into two rows** and push content down; the count sits inside the button at body size like a second label.
- **Medium** — "Needs your action" banner: warning icon and text are 15px/400, the action link is 15px primary on the same line; on 390px it wraps awkwardly ("Needs your action: 1 / waiting in review" with the link floating right).
- **Medium** — Timeline strip labels `9 AM` / `9 PM` are 11px (`text-[11px]` in `person-row.tsx`), below the 13px floor, and the strip has no padding rhythm — the bar touches the card edges at 11.25px.
- **Medium** — Avatar initials on cards: 30px avatar → **13.68px** text; 28px in shell → 12.16px. Neither is a token size.
- **Medium** — `Assign` button is secondary on every card; the primary action of the page lives top-right only, so each row's action looks identical to a neutral control.
- **Low** — Card gaps are 11.25px / 15px mixed (not 8/16/24/32).

### Calendar

- **High** — Mini calendar day cells that carry people are **64–65px tall buttons** with 9–11px avatars whose initials are **7.6px**; the month grid becomes a field of dots and unreadable letters. More than 3 people per day collapses into `+3`.
- **High** — Calendar wraps two separate cards (month grid, day timeline) with **no section spacing token**: the day panel is a nested card inside nothing, then the timeline table inside it, then rows inside that — three levels of borders.
- **Medium** — Day timeline header labels (`9 AM … 9 PM`) are 11px, and the legend uses 13px text with 10px tall swatches — thin against a dense table.
- **Medium** — "Assign on this date" sits inside the day panel header at secondary weight while the page-level `Assign task` is primary; both are at the top-right, 200px apart, two blue-adjacent actions on one screen.
- **Low** — Weekday header row uses 13px secondary; today's cell has a blue border + blue soft fill; holiday dot is a 4px brown dot (decorative dot, skill says avoid).

### Tasks

- **High** — Tabs (`Pending 2`, `In progress 0`, `In review 0`, `Done 2`) are **84px tall on 390px** and the count wraps under the label: 3 lines of vertical cost for a tab. On desktop they are 65px.
- **High** — Task rows are 65px buttons with title 15/500, meta 13/400 and a right chevron, but **row internal spacing is 11.25px / 15px mixed** and the overdue pill sits on the meta line at the same visual weight as the assignee name.
- **Medium** — Search box, person filter, client filter are three full-width 41px controls on phone that stack into 3 rows before any task is visible.
- **Medium** — "Overdue 6" section heading is **15px semi-bold red**, which reads as an error banner instead of a section title; the skill wants section = heading 20/28, status colour = badge.
- **Low** — Card borders + inner dividers both `#E3E6EB`: the row separator is heavier than the card edge feels.

### My Day

- **High** — On 390px the task title truncates to **"Aurelia ..."** with the client name right under it also truncated ("Aurelia J...") because the status badge and `Send for review` button take the row width. That is a real content loss, not polish.
- **Medium** — "Free" card: label 15/400 and body 15/400, so the status and the sentence are one block; a 24px empty panel with no hierarchy.
- **Medium** — Section headings `My Tasks` / `My requests` are 18px but sit directly on the page background with 15px gap above, 11.25px below — inconsistent section rhythm.
- **Low** — "No requests yet." centred inside a 70px card; empty state has no icon/guidance (visual only, no new feature).

### People

- **High** — On 390px every member's email truncates to 16–18 characters ("arjun@demo.dayb...", "sara@demo.daybo...") and the right side stacks `Active` + `Deactivate` at 13px each, so status, action and email all compete in a 340px row.
- **Medium** — `Active` is green text with no chip; `Inactive` is grey text; `Deactivate`/`Reactivate` are 13px text buttons with no hit-area styling (they sit under the 40px control height).
- **Medium** — "Join requests" card shows a lone sentence with 15px text and 11.25px padding; on phone it costs 120px of first screen for "No join requests waiting."
- **Low** — "7 active" under the title is 13px secondary — correct token, but the title block has 7.5px gap (off-grid).

### Settings

- **High** — Form controls are **41px** tall, inputs 41px, `time` inputs 41px, day toggles 41×41 — none of them hit the 40px/48px rule cleanly and the `Add team` button **wraps to two lines** inside a 36px-tall row on desktop.
- **Medium** — Clients list shows only a 6px colour dot + name; no chip, no spacing rhythm; the dot is decorative.
- **Medium** — "Studio working days and hours" card is very dense at the top (label 13/500 + input 41px + 11.25px gaps) and then ends with a lone `Save` primary — the only primary on the page, correct, but visually floating because the card has 15px padding.
- **Low** — `Teams` rows mix 15px name, 13px count, 13px inline link; the link colour is the only affordance.

### Login

- **Medium** — Card is centred with 15px padding, logo mark 32px, title 26px, and four controls all at 41px; hierarchy is fine but everything is one flat card on one flat background — no elevation, no ambient light, no shadow (card border only).
- **Low** — The illustration is the only visual accent and sits above the logo lockup, so the eye lands on the illustration before the title.

### Drawer: Assign

- **High** — Drawer is **solid white, no blur, no shadow**, and it covers 60% of the desktop viewport at 100% opacity; the skill asks for glass on floating layers with text areas at ≥ .92 opacity, plus a solid fallback.
- **Medium** — Step indicator (`What / When / Who`) uses 24px circles with `text-xs` (13px) and 11.25px gaps; on the last step the active circle is blue filled, inactive are grey — correct, but the connector lines are 1px with 7.5px spacing.
- **Medium** — Form controls in the drawer are 44px (`h-11` from the md size) — one size taller than the page controls (41px) for no reason.
- **Low** — Drawer header is 48px tall with a 15px title, not a heading token (20/28).

### Empty / loading / error states

- **Medium** — Empty states are sentences only ("No join requests waiting.", "No requests yet.", "Nothing scheduled for you today. Enjoy the break.") centred or left in a card; no shared padding, no icon.
- **Medium** — Loading state for the workspace is a bare text line (not captured as a screen; `state.status === "loading"` renders plain text).
- **Low** — Error state is a plain sentence.

## Cross-cutting issues (one root cause each)

1. **Root font size 15px** breaks the 8-point grid and the radius scale across every screen — fix once in `globals.css` / `tailwind.config.ts` rather than per screen.
2. **Type scale has 6+ sizes** (26, 18, 15, 13, 13.68, 12.16, 11, 7.6) instead of four.
3. **No surface language**: zero shadows, zero blur, zero ambient light; floating layers and page content share the same treatment.
4. **Control heights disagree** between page (41px), drawer (44px), touch-target (44px), small buttons (36px), tabs (65–84px), calendar cells (64px).
5. **Spacing is rem-mixed** (`gap-3`, `px-3`, `p-4`, `mt-3`, `space-y-1`) with no spacing tokens at all in `tailwind.config.ts`.

## What this pass will change (Step 2, Today only, on approval)

- Add spacing, type, glass and glow tokens to `tailwind.config.ts` + `globals.css`; set the root to 16px so every spacing value lands on the 8-point grid.
- Four type sizes only (28/36, 20/28, 16/24, 13/16), weights 400/600/700, tabular figures for times and counts.
- Layered glass on floating layers only (sidebar, mobile top/bottom bars, drawer, dialog, popover, menu) with a solid fallback; ambient light layer behind the content at ≤ 8% / 5%.
- Nothing changes in layout structure, navigation, person cards' content, Today charts, fonts or the existing colour palette; no new features, no data/auth/route changes.

## Not in scope for this audit

- Real-device rendering, Safari/macOS font smoothing, dark theme (does not exist), hover/pressed states (not screenshot-able in headless static capture), screen-reader reading order, and the 360px width check (will be run in the review loop in Step 5).
