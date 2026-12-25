import { test, expect } from "@playwright/test";

// Stands in for the live book providers, which tests must not depend on.
const results = [
  {
    title: "The Next Adventure",
    author: "Somebody Else",
    summary: "The wrong book",
    apiSource: "google_books",
  },
  {
    title: "The Next Adventure",
    author: "Test Author",
    summary: "Synopsis of the correct match",
    pageCount: 250,
    publishYear: 2020,
    apiSource: "combined",
  },
];

test("details can be searched for, picked and undone on the book page", async ({
  page,
}) => {
  await page.goto("/books/e2e-queued");
  await expect(
    page.getByRole("heading", { name: "The Next Adventure" }),
  ).toBeVisible();
  await expect(page.getByRole("button", { name: "Find details" })).toHaveCount(
    0,
  );

  const login = await page.request.post("/api/auth/login", {
    data: { password: "local-e2e-password" },
  });
  const cookie = login.headers()["set-cookie"].split(";")[0];
  await page.context().addCookies([
    {
      name: "reading-tracker-auth",
      value: cookie.slice(cookie.indexOf("=") + 1),
      domain: "127.0.0.1",
      path: "/",
      httpOnly: true,
      secure: false,
      sameSite: "Strict",
    },
  ]);
  await page.route("**/api/books/search?*", (route) =>
    route.fulfill({ json: { results } }),
  );
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  const original = "An adventure novel for reflection";
  await expect(page.getByText(original)).toBeVisible();

  await page.getByRole("button", { name: "Find details" }).click();
  await page
    .getByRole("button", { name: "Use The Next Adventure by Test Author" })
    .click();
  await expect(page.getByText("Synopsis of the correct match")).toBeVisible();
  await expect(page.getByText(original)).toHaveCount(0);
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth,
    ),
  ).toBeTruthy();

  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.getByText(original)).toBeVisible();
  const book = await (await page.request.get("/api/books/e2e-queued")).json();
  expect(book.totalPages).toBe(160);
  expect(book.status).toBe("TO_READ");
});
