import { test, expect } from "@playwright/test";

for (const [name, width] of [
  ["phone", 390],
  ["desktop", 1280],
] as const) {
  test(`status labels sit fully inside the covers on a ${name}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto("/login?returnUrl=/books");
    await page
      .getByLabel("Password", { exact: true })
      .fill("local-e2e-password");
    await page.getByRole("button", { name: "Sign In" }).click();
    const card = page.locator('main a[href="/books/e2e-queued"]');
    const label = card.getByRole("button", { name: "To Read", exact: true });
    // The arrow that opens the status menu only shows once signed in.
    await expect(label.locator("svg")).toBeVisible();

    const inside = async (inner: typeof label) => {
      const [box, cover] = [await inner.boundingBox(), await card.boundingBox()];
      expect(box!.x).toBeGreaterThanOrEqual(cover!.x);
      expect(box!.y).toBeGreaterThanOrEqual(cover!.y);
      expect(box!.x + box!.width).toBeLessThanOrEqual(cover!.x + cover!.width);
    };
    await inside(label);

    await label.click();
    for (const status of ["Next Up", "Did not finish"]) {
      const option = card.getByRole("button", { name: status, exact: true });
      await expect(option).toBeVisible();
      // Fails if anything covers the option or cuts it off.
      await option.click({ trial: true, position: { x: 30, y: 4 } });
      const bottom = (await option.boundingBox())!.height - 4;
      await option.click({ trial: true, position: { x: 30, y: bottom } });
      await inside(option);
    }
    await page.screenshot({ path: `test-results/labels-${name}.png` });
  });
}
