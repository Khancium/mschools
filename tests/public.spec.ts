import { expect, test } from "@playwright/test";
import { API_URL } from "./ports.ts";
import { heading } from "./steps.ts";

test("shows how to become a tutor", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Become a tutor" }).click();
  await expect(heading(page, "Become a tutor")).toBeVisible();
  await expect(page.getByText("You are at least 18 years old.")).toBeVisible();
  // Visitors without an account sign in first.
  await page.getByRole("link", { name: "Start an application" }).click();
  await expect(heading(page, "Sign in")).toBeVisible();
});

test("explains that a page does not exist", async ({ page }) => {
  const response = await page.goto("/no-such-page");
  expect(response?.status()).toBe(404);
  await expect(heading(page, "Page not found")).toBeVisible();
});

test("blocks framing and content from unknown addresses", async ({ page }) => {
  const response = await page.goto("/tutors");
  const headers = response!.headers();
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-content-type-options"]).toBe("nosniff");
  expect(headers["x-powered-by"]).toBeUndefined();

  const reach = (url: string) =>
    page.evaluate(
      (address) =>
        fetch(address).then(
          () => true,
          () => false,
        ),
      url,
    );
  expect(await reach(`${API_URL}/api/v1/health`)).toBe(true);
  // This server answers, so only the policy can stop the request.
  expect(await reach(`${API_URL.replace("localhost", "127.0.0.1")}/api/v1/health`)).toBe(false);
});
