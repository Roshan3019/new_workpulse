<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DayBoard — premium UI, Step 4 (People, Settings, Task panel)</title>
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
  <h1>Premium UI — Step 4: People, Settings, Task panel</h1>
  <p class="muted">Before / after, with and without glass and ambient light, captured at 1366px and 390px from the running app with a live snapshot of the demo studio (Cinegem Studio). Spacing, type sizes, control heights, radii and one glass surface only — no layout, navigation, colours, fonts or data changed.</p>

  <h2>People — before → after (1366px)</h2>
  <div class="grid">
    <figure><img src="../screenshots/before-design-pass/people-1366.png" alt="People before, desktop"><figcaption>Before — 41px fields and buttons, 13.68px metadata, rows on 12px padding, join-requests card with its own off-grid offsets</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/people-after-1366.png" alt="People after, desktop"><figcaption>After — 40px controls, 64px member rows on the 8-point grid, card padding 24, one type scale</figcaption></figure>
  </div>

  <h2>Invite panel (opens on demand)</h2>
  <div class="grid">
    <figure><img src="../screenshots/step4-people-settings/people-invite-after-1366.png" alt="People invite panel, desktop"><figcaption>Desktop — 40px email field and role segments, 40px team chips, join code on the same control height</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/people-invite-after-390.png" alt="People invite panel, phone"><figcaption>Phone — 48px fields, chips wrap, join code and Copy code sit side by side</figcaption></figure>
  </div>

  <h2>People — before → after (390px)</h2>
  <div class="grid">
    <figure><img src="../screenshots/before-design-pass/people-390.png" alt="People before, phone"><figcaption>Before</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/people-after-390.png" alt="People after, phone"><figcaption>After — 48px actions, 64px rows, status and action on one line</figcaption></figure>
  </div>

  <h2>Settings — before → after (1366px)</h2>
  <div class="grid">
    <figure><img src="../screenshots/before-design-pass/settings-1366.png" alt="Settings before, desktop"><figcaption>Before — 41px inputs and day chips, 13.68px list rows, 12px gaps</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/settings-after-1366.png" alt="Settings after, desktop"><figcaption>After — 40px controls on every card, 24px card padding, add rows that keep their button on one line</figcaption></figure>
  </div>

  <h2>Settings team members + full page</h2>
  <div class="grid">
    <figure><img src="../screenshots/step4-people-settings/settings-teams-after-1366.png" alt="Settings team members open, desktop"><figcaption>Team members — 48px checkbox rows inside a 8px inner panel</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/settings-full-after-1366.png" alt="Settings full page after, desktop"><figcaption>Full page — four cards on one 24px rhythm; clients and holidays rows are 64px</figcaption></figure>
  </div>

  <h2>Settings — before → after (390px)</h2>
  <div class="grid">
    <figure><img src="../screenshots/before-design-pass/settings-390.png" alt="Settings before, phone"><figcaption>Before</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/settings-after-390.png" alt="Settings after, phone"><figcaption>After — 48px day chips that wrap cleanly, 48px time fields</figcaption></figure>
  </div>

  <h2>Task panel — notes, schedule, comments</h2>
  <div class="grid">
    <figure><img src="../screenshots/step4-people-settings/tasks-panel-after-1366.png" alt="Task panel notes, desktop"><figcaption>Desktop — glass drawer (92% text area), 20px title, 40px status segments and tabs, tabs wrap instead of hiding File links</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/tasks-panel-schedule-after-1366.png" alt="Task panel schedule, desktop"><figcaption>Schedule — date full width, 40px start/end, 64px people rows</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/tasks-panel-comments-after-1366.png" alt="Task panel comments, desktop"><figcaption>Comments — 48px comment field with its send button on the same line</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/tasks-panel-after-390.png" alt="Task panel notes, phone"><figcaption>Phone — full-height sheet, 48px segments and tab chips</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/tasks-panel-schedule-after-390.png" alt="Task panel schedule, phone"><figcaption>Phone — schedule</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/tasks-panel-comments-after-390.png" alt="Task panel comments, phone"><figcaption>Phone — comments</figcaption></figure>
  </div>

  <h2>Glass and glow variants (1366px)</h2>
  <p class="muted">People and Settings carry no glass of their own, so the only glass in view is the shell sidebar; the pages themselves are solid cards. The glow sits on the page background and never above content.</p>
  <div class="grid">
    <figure><img src="../screenshots/step4-people-settings/people-after-1366.png" alt="People with glass and glow"><figcaption>People — glass + glow (shipped)</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/people-after-noglow-1366.png" alt="People without glow"><figcaption>No ambient light</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/settings-after-noglass-1366.png" alt="Settings without glass"><figcaption>No glass — solid sidebar</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/settings-after-neither-1366.png" alt="Settings without glass or glow"><figcaption>Neither</figcaption></figure>
  </div>

  <h2>360px width (smallest phone)</h2>
  <div class="grid">
    <figure><img src="../screenshots/step4-people-settings/people-360.png" alt="People at 360px"><figcaption>People at 360px — no sideways scroll</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/settings-360.png" alt="Settings at 360px"><figcaption>Settings at 360px — day chips wrap to two rows</figcaption></figure>
  </div>

  <h2>Measured after (computed styles, running app)</h2>
  <table>
    <thead><tr><th>Screen</th><th>Width</th><th>Type sizes</th><th>Controls</th><th>Off-grid spacing</th><th>Radii</th></tr></thead>
    <tbody>
      <tr><td>People</td><td>1366</td><td>16px ×65, 13px ×21, 20px ×1, 28px ×1</td><td>40px ×9 buttons, 40px ×5 links</td><td>0</td><td>0 / 8 / 12 / 9999</td></tr>
      <tr><td>People</td><td>390</td><td>16px ×60, 13px ×21, 20px ×1, 28px ×1</td><td>48px ×9 buttons, 64px ×3 links</td><td>0</td><td>0 / 8 / 12 / 9999</td></tr>
      <tr><td>Settings</td><td>1366</td><td>16px ×78, 13px ×18, 20px ×4, 28px ×1</td><td>40px ×19 buttons, 40px ×8 inputs</td><td>0</td><td>0 / 8 / 12 / 9999</td></tr>
      <tr><td>Settings</td><td>390</td><td>16px ×73, 13px ×18, 20px ×4, 28px ×1</td><td>48px ×19 buttons, 48px ×8 inputs</td><td>0</td><td>0 / 8 / 12 / 9999</td></tr>
      <tr><td>Task panel</td><td>1366</td><td>16 / 20 / 13 only</td><td>40px status, tabs, fields; 64px people rows</td><td>0</td><td>0 / 8 / 12 / 9999</td></tr>
    </tbody>
  </table>

  <h2>Review loop (skills/premium-ui/SKILL.md §Review loop)</h2>
  <table>
    <thead><tr><th>Criterion</th><th>Score</th><th>Evidence</th></tr></thead>
    <tbody>
      <tr><td>Hierarchy</td><td>4</td><td>One 28px title and one primary action per screen; Settings reads as four equal cards with the studio hours first; the task panel leads with the title and status, then the tab content</td></tr>
      <tr><td>Spacing</td><td>4</td><td>Zero off-grid values on People, Settings and the task panel at both widths; card padding 24, between cards 24, label spacing 8, inner panels 8</td></tr>
      <tr><td>Type</td><td>4</td><td>Only 28 / 20 / 16 / 13; the 13.68px metadata and 14px list rows are gone; counts and dates stay tabular</td></tr>
      <tr><td>Contrast</td><td>4</td><td>Same palette, unchanged: lowest pair in use is warn on warn-bg 5.37; the task panel's 92% glass keeps body text at 16.9:1 over the drawer backdrop</td></tr>
      <tr><td>Phone layout</td><td>4</td><td>48px controls everywhere, 360px checked with no sideways scroll; the task panel is a full-height sheet with wrapping tab chips</td></tr>
    </tbody>
  </table>
  <p class="muted"><strong>Round 1 found and fixed:</strong> two 50px "Add team" / "Add client" buttons (the label wrapped beside a fixed-width input, now the input flexes and the button keeps 40px), the invite dialog's role buttons at 44px and team chips at 44px, the join-requests card still on 9px chips and its own 12px offsets, a 50px-tall join-code box, the task panel's 32px status buttons and 40px tabs, its tabs overflowing sideways so "File links" was hidden, the schedule editor's Start/End fields squeezed to 144px (grid is now two columns), and the 41px "Manage members" link.</p>

  <h2>Login and the onboarding gate (same tokens, re-checked)</h2>
  <div class="grid">
    <figure><img src="../screenshots/step4-people-settings/login-1366.png" alt="Login, desktop"><figcaption>Login (1366) — 40px fields, 28px title, card padding 24; glow on the page background, never above the card</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/login-390.png" alt="Login, phone"><figcaption>Login (390) — 48px fields, no glow wash over the form</figcaption></figure>
  </div>
  <p class="muted">These two screens live outside the app shell, so they were the ones hit by the blank-preview bug from Step 2. They were re-shot here to confirm the page-background glow renders behind the card on both widths.</p>

  <h2>Reminders and the notifications popover (found in the final sweep)</h2>
  <div class="grid">
    <figure><img src="../screenshots/step4-people-settings/reminders-after-1366.png" alt="Reminders page, desktop"><figcaption>Reminders (1366) — an admin-only screen that was still on 15px table text, 44px checkbox rows and 14px phone field; now 16/13/20/28, 64px rows and a 40px field</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/reminders-after-390.png" alt="Reminders page, phone"><figcaption>Reminders (390)</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/today-bell-after-1366.png" alt="Notifications popover, desktop"><figcaption>Notifications popover — 16px padding, 16px gaps, 40px "Mark all read" target; the 12px row offset is gone</figcaption></figure>
    <figure><img src="../screenshots/step4-people-settings/today-bell-after-390.png" alt="Notifications popover, phone"><figcaption>Phone — same popover, 48px target</figcaption></figure>
  </div>
  <p class="muted">A final sweep of every file for off-grid spacing and legacy size classes turned up five leftovers: Reminders, the hold dialog (24px padding, 12px gaps, 20px heading), the notifications popover (12px padding and 4px row offsets), the My Day request form labels (6px) and one warning note in the Assign drawer (12px vertical padding). All five are fixed; the sweep now returns nothing outside the four sizes and the 8-point grid.</p>

  <h2>What did not change</h2>
  <p>No route, layout, navigation, label, colour, font family or data change. Invite by email (email, role, teams, join code, Copy code), pending invites, join requests, members with Deactivate/Reactivate, the four Settings cards with Save, team membership checkboxes, clients with colour, holidays with Add/Remove, and every task-panel tab (notes, schedule, comments, file links, history) behave exactly as before.</p>

  <h2>Worth knowing</h2>
  <p class="muted">Join requests and pending invites render empty in these shots because the demo studio snapshot has none pending; the card and list paths were checked by opening the invite panel instead. Screenshots run against a local snapshot of the demo studio data and locally served font files (this sandbox blocks Google Fonts), so pixel output can differ slightly from a live deployment. Production build and live-data checks are still to be done outside the sandbox.</p>
</main>
</body>
</html>
