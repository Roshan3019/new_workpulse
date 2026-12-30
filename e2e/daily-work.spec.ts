import { test, expect, type Page, type BrowserContext } from "@playwright/test";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

// Assign → start → review → done, for each role, on a real DayBoard studio.
// Needs (all optional; the test skips without them so CI stays green):
//   NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY   the project the app talks to
//   E2E_STUDIO_ID                                             a studio with the three accounts below
//   E2E_ADMIN_EMAIL / E2E_ADMIN_PASSWORD                      role: admin (assigns, final sign-off)
//   E2E_MEMBER_EMAIL / E2E_MEMBER_PASSWORD                    role: member (starts, sends for review)
//   E2E_OWNER_EMAIL / E2E_OWNER_PASSWORD                      role: owner (reviews and marks done)
const env = {
  url: process.env.NEXT_PUBLIC_SUPABASE_URL,
  key: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  studio: process.env.E2E_STUDIO_ID,
  admin: [process.env.E2E_ADMIN_EMAIL, process.env.E2E_ADMIN_PASSWORD] as const,
  member: [process.env.E2E_MEMBER_EMAIL, process.env.E2E_MEMBER_PASSWORD] as const,
  owner: [process.env.E2E_OWNER_EMAIL, process.env.E2E_OWNER_PASSWORD] as const,
};
const configured = Boolean(env.url && env.key && env.studio && env.admin[0] && env.member[0] && env.owner[0]);

async function signInClient(email: string, password: string): Promise<SupabaseClient> {
  const client = createClient(env.url!, env.key!, { auth: { persistSession: false } });
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || !data.user) throw error ?? new Error("sign-in failed");
  return client;
}

async function signInPage(context: BrowserContext, who: readonly [string | undefined, string | undefined]): Promise<Page> {
  const page = await context.newPage();
  await page.goto("/login");
  await page.getByLabel("Email").fill(who[0]!);
  await page.getByLabel("Password").fill(who[1]!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/(today|my-day)/);
  return page;
}

/** Opens a task from the Tasks list and returns the panel dialog. */
async function openTaskPanel(page: Page, title: string, tab: RegExp) {
  await page.goto("/tasks");
  await page.getByRole("tab", { name: tab }).click();
  await page.getByRole("button", { name: new RegExp(title) }).first().click();
  return page.getByRole("dialog", { name: title });
}

test.describe("assign → start → review → done", () => {
  test.skip(!configured, "E2E accounts and Supabase env are not set");
  test.describe.configure({ mode: "serial", timeout: 90_000 });

  const title = `E2E review ${Date.now()}`;
  let taskId = "";
  let memberId = "";
  let adminClient: SupabaseClient;
  let memberClient: SupabaseClient;

  test("admin assigns the task to a member", async () => {
    adminClient = await signInClient(env.admin[0]!, env.admin[1]!);
    memberClient = await signInClient(env.member[0]!, env.member[1]!);
    const { data: me } = await memberClient.auth.getUser();
    memberId = me.user!.id;
    const { data: adminUser } = await adminClient.auth.getUser();
    const { data, error } = await adminClient
      .from("tasks")
      .insert({ studio_id: env.studio, title, status: "pending", needs_review: true, created_by: adminUser.user!.id, assignee_ids: [memberId] })
      .select("id")
      .single();
    if (error) throw error;
    taskId = data.id as string;
  });

  test("member sees the task, starts it, and sends it for review", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await signInPage(context, env.member);
    await page.goto("/my-day");
    const row = page.getByRole("listitem").filter({ hasText: title });
    await expect(row).toBeVisible();
    await row.getByRole("button", { name: /Start/ }).click();
    await expect(row.getByText("In progress")).toBeVisible();
    await row.getByRole("button", { name: /Send for review/ }).click();
    await expect(row.getByText("In review")).toBeVisible();
    await context.close();
  });

  test("member has no move left once the task is in review", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await signInPage(context, env.member);
    await page.goto("/my-day");
    const row = page.getByRole("listitem").filter({ hasText: title });
    await expect(row.getByText("In review")).toBeVisible();
    await expect(row.getByRole("button")).toHaveCount(0);
    await context.close();
  });

  test("owner gets the review notification and marks the task done", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await signInPage(context, env.owner);
    await page.getByRole("button", { name: /Notifications/ }).first().click();
    await expect(page.getByRole("dialog", { name: "Notifications" }).getByText(`Ready for review: ${title}`)).toBeVisible();
    await page.keyboard.press("Escape");
    const panel = await openTaskPanel(page, title, /In review/);
    await panel.getByRole("button", { name: "Done" }).click();
    // The save is async: poll the database until the status lands (or fail with the panel text).
    await expect
      .poll(async () => (await adminClient.from("tasks").select("status").eq("id", taskId).single()).data?.status, {
        message: "task status in the database after owner marks done",
        timeout: 20_000,
      })
      .toBe("done");
    await context.close();
  });

  test("admin sees the finished task and its history", async ({ browser }) => {
    const context = await browser.newContext();
    const page = await signInPage(context, env.admin);
    const panel = await openTaskPanel(page, title, /Done/);
    await expect(panel.getByRole("button", { name: "Done" })).toHaveAttribute("aria-pressed", "true");
    // The history line is written by the owner's save. Check the database first, then the panel.
    await expect
      .poll(async () => {
        const { data } = await adminClient.from("task_activity").select("text").eq("task_id", taskId);
        return (data ?? []).some((r) => /set status to Done/.test(r.text as string));
      }, { message: "history row in the database for the owner's Done", timeout: 20_000 })
      .toBe(true);
    await panel.getByRole("tab", { name: /History/ }).click();
    await expect(panel.getByText(/set status to Done/)).toBeVisible({ timeout: 15_000 });
    await context.close();
  });

  test.afterAll(async () => {
    if (adminClient && taskId) await adminClient.from("tasks").delete().eq("id", taskId);
  });
});
