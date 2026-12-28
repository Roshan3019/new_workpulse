import { test, expect } from "@playwright/test";

test("admin can find who is free, assign, and open a date", async ({ page }) => {
  await page.goto("/today");
  await expect(page.getByRole("heading", { name: "Today" })).toBeVisible();
  await expect(page.getByText("Free now")).toBeVisible();
  await expect(page.getByText("Free people by hour")).toBeVisible();
  await expect(page.getByText("Tasks by status")).toBeVisible();
  await expect(page.getByText(/Most free at/)).toBeVisible();

  // Assign flow: open the panel from the page's primary action.
  await page.getByRole("button", { name: "Assign task" }).first().click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByPlaceholder("e.g. Edit wedding teaser").fill("Smoke test task");
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText("Hours needed")).toBeVisible();
  await page.getByRole("button", { name: "Next" }).click();
  await expect(page.getByText(/People with a matching free slot come first/)).toBeVisible();
  await page.keyboard.press("Escape");

  // Calendar: open a date and see its day detail.
  await page.goto("/calendar");
  await expect(page.getByRole("heading", { name: "Calendar" })).toBeVisible();
  const todayCell = page.getByRole("button", { name: new RegExp(new Date().toISOString().slice(0, 10)) }).first();
  await todayCell.click();
  await expect(page.getByText("Day timeline")).toBeVisible();
  await page.getByRole("button", { name: /Open task: Aurelia launch teaser edit/ }).first().click();
  await expect(page.getByRole("dialog", { name: /Aurelia launch teaser edit/ })).toBeVisible();
  await page.keyboard.press("Escape");

  // Tasks: tab switch works.
  await page.goto("/tasks");
  await expect(page.getByRole("heading", { name: "Tasks" })).toBeVisible();
  await page.getByRole("tab", { name: /Overdue/ }).click();
  await expect(page.getByRole("tab", { name: /Overdue/ })).toHaveAttribute("aria-selected", "true");
});
