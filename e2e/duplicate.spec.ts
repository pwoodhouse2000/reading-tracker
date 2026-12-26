import { test, expect } from "@playwright/test";

test("adding a book that's already there warns before adding it again", async ({
  page,
}) => {
  // Stands in for the live providers. It supplies everything the server would
  // otherwise look up when saving.
  const result = {
    title: "Current Voyage: A Novel",
    author: "Test Author",
    summary: "Another edition",
    coverImageUrl: "https://covers.openlibrary.org/b/id/1-L.jpg",
    category: "FICTION",
  };
  await page.route("**/api/books/search**", (route) =>
    route.fulfill({ json: { results: [result] } }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/login?returnUrl=/books/new");
  await page.getByLabel("Password", { exact: true }).fill("local-e2e-password");
  await page.getByRole("button", { name: "Sign In" }).click();
  await page.waitForURL("**/books/new");

  await page.getByPlaceholder(/Search by title/).fill("current voyage");
  await page.getByRole("button", { name: /Current Voyage: A Novel/ }).click();
  await page.locator('textarea[name="thoughts"]').fill("Kept while I decide");
  await page.getByRole("button", { name: "Add Book" }).click();

  const warning = page.getByRole("alert").filter({ hasText: "already have" });
  await expect(warning).toContainText("Current Voyage by Test Author");
  await expect(
    warning.getByRole("link", { name: "See that book" }),
  ).toHaveAttribute("href", "/books/e2e-reading");
  await expect(page.locator('textarea[name="thoughts"]')).toHaveValue(
    "Kept while I decide",
  );
  await page.screenshot({ path: "test-results/duplicate-mobile.png" });

  await warning.getByRole("button", { name: "Add anyway" }).click();
  await page.waitForURL("**/books");
  const books = await (await page.request.get("/api/books")).json();
  const titles = books.map((book: { title: string }) => book.title);
  expect(titles).toContain("Current Voyage");
  // Leave the library as the other tests expect it.
  const added = books.find(
    (book: { title: string }) => book.title === result.title,
  );
  // Sent by the page: page.request won't send the Secure cookie over HTTP.
  const deleted = await page.evaluate(
    async (id) => (await fetch(`/api/books/${id}`, { method: "DELETE" })).ok,
    added.id,
  );
  expect(deleted).toBe(true);
});
