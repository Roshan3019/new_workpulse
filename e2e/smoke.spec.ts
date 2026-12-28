import { test, expect, type Page } from "@playwright/test";

// Needs a real account on the DayBoard Supabase project (set E2E_EMAIL and E2E_PASSWORD).
// Without them the test is skipped, so CI stays green on the public login page only.
const email = process.env.E2E_EMAIL;
const password = process.env.E2E_PASSWORD;

async function signIn(page: Page) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email!);
  await page.getByLabel("Password").fill(password!);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/(today|my-day)/);
}

test.describe("signed-in flows", () => {
  test.skip(!email || !password, "E2E_EMAIL and E2E_PASSWORD are not set");

  test("admin can see Today, open Assign, and reach Calendar and Tasks", async ({ page }) => {
    await signIn(page);
    await page.goto("/today");
    await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
    await expect(page.getByText("Free now")).toBeVisible();
    await expect(page.getByText("Free people by hour")).toBeVisible();

    await page.getByRole("button", { name: "Assign task" }).first().click();
    await expect(page.getByRole("dialog")).toBeVisible();
    await page.keyboard.press("Escape");

    await page.goto("/calendar");
    await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();

    await page.goto("/tasks");
    await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible();
    await page.getByRole("tab", { name: /Overdue/ }).click();
    await expect(page.getByRole("tab", { name: /Overdue/ })).toHaveAttribute("aria-selected", "true");
  });

  test("member can file a busy request from My Day", async ({ page }) => {
    await signIn(page);
    await page.goto("/my-day");
    await expect(page.getByRole("heading", { name: "My Day" })).toBeVisible();
    await page.getByRole("button", { name: "I'm busy" }).click();
    await expect(page.getByRole("button", { name: "Send request" })).toBeVisible();
  });
});
