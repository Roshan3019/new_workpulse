---
name: premium-ui
description: Rules and review loop for a calm, premium, easy-to-read product UI. Use for any visual or layout change in DayBoard.
---

# Premium UI

Premium means clear, consistent and finished. Readability always wins over effects.

## 1. Visual hierarchy
- Each screen answers one question. Name it before designing.
- Order: page title and primary action, then the main content, then supporting content.
- One primary button per screen. Secondary actions are quieter; destructive ones are separate.
- Build hierarchy with size, weight, spacing and position before colour.
- Squint test: with the screenshot blurred, the most important item still stands out.

## 2. 8-point grid
- Spacing: 8, 16, 24, 32, 48, 64. Use 4 only inside small controls.
- Inside a group 8, between items 16, card padding 16 or 24, between sections 32.
- Control heights 40 on desktop, 48 on phone. Align to shared edges.
- No arbitrary values such as `p-[13px]`.

## 3. Type scale: exactly four sizes
| Token | Size / line | Use |
|---|---|---|
| title | 28 / 36 | page title, one per page |
| heading | 20 / 28 | sections, drawer titles |
| body | 16 / 24 | text, rows, inputs, buttons |
| caption | 13 / 16 | labels, times, metadata |
Weights 400, 600, 700. Plus Jakarta Sans for title and heading, Inter for the rest. Tabular figures for times and counts.

## 4. Layered glass (floating layers only)
- Use on: sidebar, phone top and bottom bars, drawer, dialogs, popovers, menus.
- Never on: person cards, task rows, tables, charts or form fields. These stay solid.
- Light: background rgba(255,255,255,.72), blur 16px, 1px border #E3E6EB, one soft shadow.
- Drawer and dialog text areas use at least .92 opacity.
- Provide a solid fallback without `backdrop-filter` and for reduced transparency.

## 5. Ambient light
- A fixed, static CSS layer behind the app: two large, very soft radial glows (accent blue about 8%, green about 5%) on #F7F8FA, in opposite corners.
- No animation, images or canvas. It never sits above content or catches clicks.
- Dark theme, if present: lower opacity.
- If a user would notice it before the content, it is too strong.

## Keep out
Gradient text, neon glows, glass on content, emoji icons, decorative badges and dots, uppercase tracked labels, animation without feedback value.

## States
Every control: default, hover, focus-visible, pressed, disabled, loading, error. Every screen: loading, empty, error. Motion 150-200ms, respects reduced motion.

## Review loop (required)
1. Screenshot at 1366px and 390px before changing.
2. Change one screen.
3. Screenshot again and look at the images.
4. Score 1-5: hierarchy, spacing, type, contrast, phone layout. Fix anything below 4. Two rounds at most, then report what is left.
5. Check WCAG AA contrast with glass and glow in place, keyboard use and 360px width.
