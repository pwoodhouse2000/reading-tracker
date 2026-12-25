import { test, expect } from "@playwright/test";

test("repeated wrong passwords are blocked with a clear message", async ({
  page,
}) => {
  // Its own address, so the other tests can still sign in.
  await page.setExtraHTTPHeaders({ "x-forwarded-for": "203.0.113.50" });
  await page.goto("/login");
  const signIn = async (password: string) => {
    await page.getByLabel("Password", { exact: true }).fill(password);
    const response = page.waitForResponse("**/api/auth/login");
    await page.getByRole("button", { name: "Sign In" }).click();
    return (await response).status();
  };
  for (let i = 0; i < 4; i++) expect(await signIn(`wrong-${i}`)).toBe(401);
  await expect(page.getByText("Invalid password")).toBeVisible();
  expect(await signIn("wrong-again")).toBe(429);
  await expect(
    page.getByText("Too many wrong passwords. Try again in 15 minutes."),
  ).toBeVisible();
  expect(await signIn("local-e2e-password")).toBe(429);
  await expect(page).toHaveURL(/\/login/);
});
