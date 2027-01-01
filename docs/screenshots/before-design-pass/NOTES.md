# Before screenshots — premium UI pass

Captured before any premium UI change, at 1366px and 390px, straight from the current branch.

| File | Screen |
|---|---|
| today-1366.png / today-390.png | Today (admin) |
| calendar-1366.png / calendar-390.png | Calendar |
| tasks-1366.png / tasks-390.png | Tasks |
| people-1366.png / people-390.png | People |
| settings-1366.png / settings-390.png | Settings |
| my-day-1366.png / my-day-390.png | My Day |
| login-1366.png / login-390.png | Login |
| today-assign-1366.png / today-assign-390.png | Assign drawer (opened from Today) |
| today-profile-390.png | Profile menu on phone |
| my-day-busy-1366.png | I'm busy dialog (My Day) |

## How they were captured

- Dev server: `npm run dev -- -H 0.0.0.0 -p 3000`.
- Headless Chromium from `@sparticuz/chromium` + `puppeteer-core` (npm only; Playwright/Google CDNs are blocked in this sandbox).
- Signed-in screens use a real snapshot of the demo studio (`Cinegem Studio (demo)`) exported from the live Supabase project. The snapshot is served back to the browser at the Supabase REST layer because this sandbox cannot reach `supabase.co`. No app code is changed and nothing is written to the database.
- Inter and Plus Jakarta Sans are loaded from local woff2 files (Google Fonts is blocked here), so typography matches production.
- The Next.js dev overlay badge is hidden in the capture so it does not sit over the UI.
