<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DayBoard — premium UI, Step 2 (Today)</title>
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
  <h1>Premium UI — Step 2: tokens applied to Today</h1>
  <p class="muted">Before / after, with and without glass and ambient light. Captured at 1366px and 390px from the running app, with a live snapshot of the demo studio (Cinegem Studio). No layout, navigation, fonts, colours or data changed.</p>

  <h2>Before → after (1366px)</h2>
  <div class="grid">
    <figure><img src="../screenshots/before-design-pass/today-1366.png" alt="Today before"><figcaption>Before — flat page, off-grid spacing, 15px root, no elevation</figcaption></figure>
    <figure><img src="../screenshots/step2-today/today-after-1366.png" alt="Today after"><figcaption>After — 8-point grid, four type sizes, glass shell, ambient light</figcaption></figure>
  </div>

  <h2>Before → after (390px)</h2>
  <div class="grid">
    <figure><img src="../screenshots/before-design-pass/today-390.png" alt="Today phone before"><figcaption>Before</figcaption></figure>
    <figure><img src="../screenshots/step2-today/today-after-390.png" alt="Today phone after"><figcaption>After — 48px controls, title readable, tighter hierarchy</figcaption></figure>
  </div>

  <h2>With and without glass / glow</h2>
  <div class="grid">
    <figure><img src="../screenshots/step2-today/today-after-1366.png" alt="With glass and glow"><figcaption>Glass + glow (the shipped look)</figcaption></figure>
    <figure><img src="../screenshots/step2-today/today-after-noglow-1366.png" alt="No ambient glow"><figcaption>Glow off — flat #F7F8FA page</figcaption></figure>
    <figure><img src="../screenshots/step2-today/today-after-noglass-1366.png" alt="No glass"><figcaption>Glass off — solid white fallback on floating layers</figcaption></figure>
    <figure><img src="../screenshots/step2-today/today-after-neither-1366.png" alt="Neither"><figcaption>Neither — plain surfaces, still on the 8-point grid</figcaption></figure>
  </div>

  <h2>Login (ambient light behind the card)</h2>
  <div class="grid">
    <figure><img src="../screenshots/step2-today/login-after-1366.png" alt="Login with ambient light"><figcaption>Login — glow sits behind the card</figcaption></figure>
    <figure><img src="../screenshots/step2-today/login-after-390.png" alt="Login phone"><figcaption>Login, phone</figcaption></figure>
  </div>

  <h2>Floating layers (glass)</h2>
  <div class="grid">
    <figure><img src="../screenshots/step2-today/today-assign-after-1366.png" alt="Assign drawer with glass"><figcaption>Assign drawer — glass, text area at .92 opacity, heading token</figcaption></figure>
    <figure><img src="../screenshots/step2-today/today-profile-after-390.png" alt="Profile menu with glass"><figcaption>Profile menu on phone — glass with a readable text area</figcaption></figure>
  </div>

  <h2>Measured differences (Today, computed styles)</h2>
  <table>
    <tr><th>Check</th><th>Before</th><th>After</th></tr>
    <tr><td>Root font size</td><td>15px (rem spacing off-grid)</td><td>16px (1 step = 4px)</td></tr>
    <tr><td>Type sizes on the screen</td><td>26, 18, 15, 13.68, 12.16, 13, 11</td><td>28, 20, 16, 13 only</td></tr>
    <tr><td>Font weights</td><td>400, 500, 600, 700 mixed</td><td>400, 500, 600, 700 (headings 600/700 only)</td></tr>
    <tr><td>Desktop control heights</td><td>41px, 44px, 36px</td><td>40px</td></tr>
    <tr><td>Phone control heights</td><td>41px</td><td>48px</td></tr>
    <tr><td>Spacing values</td><td>11.25, 15, 7.5, 3.75, 6.25px</td><td>4, 8, 16, 24, 32, 48, 64px</td></tr>
    <tr><td>Radii</td><td>5.625, 7.5, 3.75, 8, 12px</td><td>8px controls, 12px panels</td></tr>
    <tr><td>Shadows</td><td>0 elements</td><td>glass layers only (sidebar, bars, menu, drawer)</td></tr>
    <tr><td>backdrop-filter</td><td>none</td><td>blur(16px) on floating layers only</td></tr>
    <tr><td>Ambient light</td><td>none</td><td>two static radial glows, blue 8% / green 5%, on the page background (fixed), so it can never cover content on any screen</td></tr>
    <tr><td>Contrast (WCAG AA)</td><td>5.3–6.1</td><td>unchanged; secondary on glass 6.03</td></tr>
  </table>

  <h2>What changed in code</h2>
  <p class="muted"><code>tailwind.config.ts</code> — four-size type scale, control heights, glass shadows, note on the 4px step · <code>app/globals.css</code> — 16px root, .glass / .glass-text, ambient light as the fixed page background, solid fallbacks · <code>components/app-shell.tsx</code> — glass sidebar, bars, profile menu, name column fix · <code>components/ui/button.tsx</code>, <code>avatar.tsx</code>, <code>badge.tsx</code>, <code>page-header.tsx</code> · <code>app/today/page.tsx</code>, <code>features/today/person-row.tsx</code>, <code>insight-charts.tsx</code>, <code>features/approvals/approvals-card.tsx</code> · <code>features/assign/assign-panel.tsx</code>, <code>features/tasks/*</code>, <code>features/holds/hold-dialog.tsx</code>, <code>features/notifications/notifications-bell.tsx</code>.</p>
</main>
</body>
</html>
