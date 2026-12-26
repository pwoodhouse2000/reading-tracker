import { test, expect, type Page } from "@playwright/test";

const controls = (page: Page) => [
  page.getByRole("button", { name: "📋 To Read", exact: true }),
  page.getByRole("switch", { name: "Group by status" }),
  page.getByLabel("Filter category"),
  page.getByLabel("Finished year"),
];

test("on a phone the filters open from a button and books show first", async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/books");
  const filters = page.getByRole("button", { name: "Filters", exact: true });
  await expect(filters).toHaveAttribute("aria-expanded", "false");
  for (const control of controls(page)) await expect(control).toBeHidden();
  const firstBook = page.locator('main a[href^="/books/e2e"]').first();
  expect((await firstBook.boundingBox())!.y).toBeLessThan(560);
  await page.screenshot({ path: "test-results/filters-closed.png" });

  await filters.click();
  for (const control of controls(page)) await expect(control).toBeVisible();
  await page.getByRole("button", { name: "📋 To Read", exact: true }).click();
  await page.getByLabel("Filter category").selectOption("NON_FICTION");
  await page.screenshot({ path: "test-results/filters-open.png" });
  await filters.click();

  // Closed again, it still says why the list is short.
  await expect(page.getByText("Showing To Read · Non-Fiction")).toBeVisible();
  await expect(
    page.getByText("The Next Adventure", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByText("Current Voyage", { exact: true })).toHaveCount(0);
  await page.screenshot({ path: "test-results/filters-active.png" });
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();

  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(page.getByText(/^Showing/)).toHaveCount(0);
  await expect(
    page.getByText("Current Voyage", { exact: true }).first(),
  ).toBeVisible();
});

test("signed in, the library fits a narrow phone", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await page.goto("/login?returnUrl=/books");
  await page.getByLabel("Password", { exact: true }).fill("local-e2e-password");
  await page.getByRole("button", { name: "Sign In" }).click();
  await expect(
    page.getByRole("button", { name: "Add Covers & Summaries" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Add Book" })).toBeVisible();
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();
});

test("on a wide screen the filters are always shown", async ({ page }) => {
  await page.goto("/books");
  for (const control of controls(page)) await expect(control).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Filters", exact: true }),
  ).toBeHidden();
});
