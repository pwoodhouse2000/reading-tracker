import { test, expect } from "@playwright/test";

for (const [name, returnUrl, landing] of [
  ["a page on this site", "/settings", /127\.0\.0\.1:3017\/settings/],
  ["another site", "//example.com/fake", /127\.0\.0\.1:3017\/$/],
] as const) {
  test(`signing in from a link to ${name}`, async ({ page }) => {
    await page.route((url) => url.hostname === "example.com", (route) =>
      route.fulfill({ body: "another site" }),
    );
    await page.goto(`/login?returnUrl=${encodeURIComponent(returnUrl)}`);
    await page
      .getByLabel("Password", { exact: true })
      .fill("local-e2e-password");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(landing);
    await expect(page.getByLabel("Password", { exact: true })).toHaveCount(0);
  });
}
