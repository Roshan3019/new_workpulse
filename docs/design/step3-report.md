<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DayBoard — premium UI, Step 3 (Calendar, Tasks, My Day, Assign)</title>
<style>
  :root { --ink:#16181D; --secondary:#5B6270; --border:#E3E6EB; --bg:#F7F8FA; --primary:#2F5BEA; }
  * { box-sizing: border-box; }
  body { margin:0; padding:32px 16px 64px; font:16px/24px Inter, system-ui, sans-serif; color:var(--ink); background:var(--bg); }
  main { max-width: 1100px; margin: 0 auto; }
  h1 { font: 700 28px/36px "Plus Jakarta Sans", Inter, sans-serif; margin: 0 0 8px; }
  h2 { font: 600 20px/28px "Plus Jakarta Sans", Inter, sans-serif; margin: 32px 0 8px; }
  p { margin: 8px 0; color: var(--ink); }
  .muted { color: var(--secondary); font-size: 13px; line-height: 16px; }
  .grid { display: grid; gap: 16px; grid-template-columns: repeat(auto-fit, minmax(320px, 1fr)); }
  figure { margin: 0; background: #fff; border: 1px solid var(--border); border-radius: 12px; padding: 16px; }
  figure img { width: 100%; height: auto; border-radius: 8px; border: 1px solid var(--border); display:block; }
  figcaption { margin-top: 8px; font-size: 13px; line-height: 16px; color: var(--secondary); }
  table { border-collapse: collapse; width: 100%; background: #fff; border: 1px solid var(--border); border-radius: 12px; overflow: hidden; font-size: 13px; }
  th, td { text-align: left; padding: 8px 16px; border-bottom: 1px solid var(--border); }
  th { background: var(--bg); font-weight: 600; }
  code { background: var(--bg); padding: 1px 4px; border-radius: 4px; }
</style>
</head>
<body>
<main>
  <h1>Premium UI — Step 3: Calendar, Tasks, My Day, Assign drawer</h1>
  <p class="muted">Before / after, with and without glass and ambient light, captured at 1366px and 390px from the running app with a live snapshot of the demo studio (Cinegem Studio). Spacing, type sizes, control heights and radii only — no layout, navigation, colours, fonts or data changed.</p>

  <h2>Calendar — before → after (1366px)</h2>
  <div class="grid">
    <figure><img src="../screenshots/before-design-pass/calendar-1366.png" alt="Calendar before, desktop"><figcaption>Before — 13.68px labels, 36px Gantt bars, 41px selects, no elevation, name column squeezed</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/calendar-after-1366.png" alt="Calendar after, desktop"><figcaption>After — 40px controls, day card and month on the same 24px rhythm, glass shell, ambient light</figcaption></figure>
  </div>

  <h2>Calendar — day timeline (full page, 1366px)</h2>
  <div class="grid">
    <figure><img src="../screenshots/step3-calendar-tasks-myday/calendar-full-after-1366.png" alt="Calendar full page after, desktop"><figcaption>Day timeline: name column 192px (aligned to the 16px card gutter), 48px axis row, 64px person rows, 48px bars, caption-size labels</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/calendar-full-after-390.png" alt="Calendar full page after, phone"><figcaption>Phone: one list per person, 48px rows, 128px time column (7 characters fit at 360px)</figcaption></figure>
  </div>

  <h2>Calendar — before → after (390px)</h2>
  <div class="grid">
    <figure><img src="../screenshots/before-design-pass/calendar-390.png" alt="Calendar before, phone"><figcaption>Before</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/calendar-after-390.png" alt="Calendar after, phone"><figcaption>After — 48px month buttons, 16px gutter between date cells</figcaption></figure>
  </div>

  <h2>Tasks — before → after (1366px)</h2>
  <div class="grid">
    <figure><img src="../screenshots/before-design-pass/tasks-1366.png" alt="Tasks before, desktop"><figcaption>Before — 41px filters, 42px tabs, 12px row padding off the grid</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/tasks-after-1366.png" alt="Tasks after, desktop"><figcaption>After — 40px filters, 40px tab row, 56px rows on the 8-point grid</figcaption></figure>
  </div>

  <h2>Tasks — before → after (390px)</h2>
  <div class="grid">
    <figure><img src="../screenshots/before-design-pass/tasks-390.png" alt="Tasks before, phone"><figcaption>Before</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/tasks-after-390.png" alt="Tasks after, phone"><figcaption>After — 48px search and filters, stacked tab labels readable at 360px</figcaption></figure>
  </div>

  <h2>My Day — before → after (1366px)</h2>
  <div class="grid">
    <figure><img src="../screenshots/before-design-pass/my-day-1366.png" alt="My Day before, desktop"><figcaption>Before — hero title 30px (off the four sizes), 41px form fields</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/my-day-after-1366.png" alt="My Day after, desktop"><figcaption>After — title 28px, caption label, 40px controls, card rhythm 24px</figcaption></figure>
  </div>

  <h2>My Day — before → after (390px)</h2>
  <div class="grid">
    <figure><img src="../screenshots/before-design-pass/my-day-390.png" alt="My Day before, phone"><figcaption>Before</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/my-day-after-390.png" alt="My Day after, phone"><figcaption>After — 48px buttons, 64px rows</figcaption></figure>
  </div>

  <h2>Assign drawer — What / When / Who</h2>
  <div class="grid">
    <figure><img src="../screenshots/step3-calendar-tasks-myday/today-assign-after-1366.png" alt="Assign drawer step 1, desktop"><figcaption>Step 1 — 40px fields, 16px label spacing, glass drawer with a 92% text area</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/today-assign-when-after-1366.png" alt="Assign drawer step 2, desktop"><figcaption>Step 2 — “Find a time” card on 24px padding, 40px segment buttons</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/today-assign-who-after-1366.png" alt="Assign drawer step 3, desktop"><figcaption>Step 3 — 64px people rows, 16px gaps, plain-word conflict chips</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/today-assign-optional-after-1366.png" alt="Assign drawer optional details, desktop"><figcaption>Optional details — 16px between fields, 40px priority segments, 80px notes box</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/today-assign-after-390.png" alt="Assign drawer step 1, phone"><figcaption>Phone — full-screen drawer, 48px fields</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/today-assign-when-after-390.png" alt="Assign drawer step 2, phone"><figcaption>Phone — step 2</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/today-assign-who-after-390.png" alt="Assign drawer step 3, phone"><figcaption>Phone — step 3</figcaption></figure>
  </div>

  <h2>Glass and glow variants (1366px)</h2>
  <p class="muted">The same Calendar screen with the ambient light switched off, the glass switched off, and both off. Glass is only ever on floating layers (sidebar, phone bars, drawer, menus); the glow sits on the page background, never above content.</p>
  <div class="grid">
    <figure><img src="../screenshots/step3-calendar-tasks-myday/calendar-after-1366.png" alt="Calendar with glass and glow"><figcaption>Glass + glow (shipped)</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/calendar-after-noglow-1366.png" alt="Calendar without glow"><figcaption>No ambient light</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/calendar-after-noglass-1366.png" alt="Calendar without glass"><figcaption>No glass — solid surfaces</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/calendar-after-neither-1366.png" alt="Calendar without glass or glow"><figcaption>Neither</figcaption></figure>
  </div>

  <h2>Measured after (computed styles, running app)</h2>
  <table>
    <thead><tr><th>Screen</th><th>Width</th><th>Type sizes</th><th>Controls</th><th>Off-grid spacing</th><th>Radii</th></tr></thead>
    <tbody>
      <tr><td>Calendar</td><td>1366</td><td>16px ×237, 13px ×49, 20px ×2, 28px ×1</td><td>40px buttons/selects (date cells 64/68px are grid cells)</td><td>0</td><td>0 / 8 / 12 / 9999</td></tr>
      <tr><td>Calendar</td><td>390</td><td>16px ×203, 13px ×34, 20px ×2, 28px ×1</td><td>48px buttons/selects, 64px date cells</td><td>0</td><td>0 / 8 / 12 / 9999</td></tr>
      <tr><td>Tasks</td><td>1366</td><td>16px ×74, 13px ×42, 28px ×1</td><td>40px buttons/selects/input, 56px rows</td><td>0</td><td>0 / 8 / 12 / 9999</td></tr>
      <tr><td>Tasks</td><td>390</td><td>16px ×69, 13px ×42, 28px ×1</td><td>48px buttons/selects/input, 72–82px stacked rows</td><td>0</td><td>0 / 8 / 12 / 9999</td></tr>
      <tr><td>My Day</td><td>1366</td><td>16px ×31, 13px ×9, 20px ×2, 28px ×1</td><td>40px buttons/links</td><td>0</td><td>0 / 8 / 12 / 9999</td></tr>
      <tr><td>My Day</td><td>390</td><td>16px ×26, 13px ×9, 20px ×2, 28px ×1</td><td>48px buttons, 64px links</td><td>0</td><td>0 / 8 / 12 / 9999</td></tr>
    </tbody>
  </table>

  <h2>360px width (smallest phone)</h2>
  <div class="grid">
    <figure><img src="../screenshots/step3-calendar-tasks-myday/calendar-360.png" alt="Calendar full page at 360px"><figcaption>Calendar at 360px — no sideways scroll; the phone day list keeps its time column</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/tasks-360.png" alt="Tasks at 360px"><figcaption>Tasks at 360px — four tabs, labels fit on two lines</figcaption></figure>
    <figure><img src="../screenshots/step3-calendar-tasks-myday/today-assign-360.png" alt="Assign drawer at 360px"><figcaption>Assign drawer at 360px — fields keep their 48px height</figcaption></figure>
  </div>

  <h2>Review loop (skills/premium-ui/SKILL.md §Review loop)</h2>
  <table>
    <thead><tr><th>Criterion</th><th>Score</th><th>Evidence</th></tr></thead>
    <tbody>
      <tr><td>Hierarchy</td><td>4</td><td>One 28px title and one primary action per screen; Calendar puts the month first and the selected day below it; Tasks keeps the status tabs as the loudest list control; My Day leads with the hero task at 28px</td></tr>
      <tr><td>Spacing</td><td>4</td><td>Zero off-grid padding, margin or gap on all six screen widths; card padding 24, between cards 24, inside groups 4–16</td></tr>
      <tr><td>Type</td><td>4</td><td>Only 28 / 20 / 16 / 13; the 30px My Day hero and the 13.68px Calendar labels are gone; times and counts use tabular figures</td></tr>
      <tr><td>Contrast</td><td>4</td><td>AA on every pair in use: ink 17.8, secondary 6.1 (5.8 on the page background), primary 5.5, white on primary 5.5, free 5.5, warn 5.4, overdue 5.8 — measured with glass and glow in place</td></tr>
      <tr><td>Phone layout</td><td>4</td><td>48px controls, 360px checked with no sideways scroll; the day list fits its time column and label at 360px</td></tr>
    </tbody>
  </table>
  <p class="muted">Round 1 found and fixed: 12px top/bottom padding on task rows, 2px gaps in the phone date dots and tab labels, 56px-tall task rows (now 56 genuine), a 6px stray select height on the Tasks filters (now 40), 42px tab heights on desktop, 16px/24px icon-only controls (bell, profile, drawer closes), a 12px sidebar name wrap and a 42px "Sign out" link. Keyboard walk: focus order is sidebar → shell → page, every stop has a 2px primary ring with a 2px offset, and no focus stop is smaller than 40px. Round 2 found nothing below 4.</p>

  <h2>What did not change</h2>
  <p>No route, layout, navigation, label, colour, font family or data change. The month grid, day timeline, phone day list, status tabs, Overdue section, hero task logic and the Assign three-step flow all behave exactly as before. Shared fixes that reached other screens: icon-only buttons (task panel close, hold dialog close, notification bell, profile button) now follow the same 40px / 48px control size, and the sidebar "Sign out" link is a full-size target.</p>

  <h2>Worth knowing</h2>
  <p class="muted">Screenshots run against a local snapshot of the demo studio data and locally served font files (this sandbox blocks Google Fonts), so pixel output can differ slightly from a live deployment. Production build and live-data checks are still to be done outside the sandbox.</p>
</main>
</body>
</html>
