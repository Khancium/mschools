import { expect, test } from "@playwright/test";
import { TUTOR_EMAIL } from "./accounts.ts";
import { heading, registerNewUser, signIn } from "./steps.ts";

test("a student asks for help and for a tutor", async ({ page }) => {
  await page.goto("/help");
  await page.getByText("Cancelling a lesson").click();
  await expect(page.getByText(/until 24 hours before the start/)).toBeVisible();
  // Visitors read the help texts. The assistant is for signed-in users.
  await expect(page.getByLabel("Your question")).toHaveCount(0);

  await registerNewUser(page);
  await page.getByRole("link", { name: "Help" }).click();
  await expect(heading(page, "Help")).toBeVisible();
  await page.getByLabel("Your question").fill("How do I cancel?");
  await page.getByRole("button", { name: "Ask", exact: true }).click();
  await expect(page.getByText("Assistant: Open the lesson under Lessons")).toBeVisible();

  await page.getByRole("link", { name: "Find a tutor" }).click();
  await page.getByRole("button", { name: "Suggest tutors" }).click();
  await expect(page.getByText("Describe what you want to learn")).toBeVisible();
  await page.getByLabel("What do you want to learn?").fill("English for job interviews");
  await page.getByRole("button", { name: "Suggest tutors" }).click();
  const suggested = page.getByRole("list", { name: "Suggested tutors" });
  await expect(suggested.getByRole("link", { name: "Sample Tutor" })).toBeVisible();
  await expect(suggested.getByText("Teaches what you are looking for.")).toBeVisible();
});

test("a tutor uses a suggested text, which is not saved by itself", async ({ page }) => {
  await signIn(page, TUTOR_EMAIL);
  await page.getByRole("link", { name: "Tutor profile" }).click();
  await page.getByLabel("Biography").fill("I teach English to adults who work.");
  await page.getByRole("button", { name: "Suggest a text" }).click();
  await page.getByRole("button", { name: "Use this text" }).click();
  await expect(page.getByLabel("Headline (optional)")).toHaveValue("Clear lessons for busy people");
  await page.reload();
  await expect(page.getByLabel("Headline (optional)")).not.toHaveValue(
    "Clear lessons for busy people",
  );
});
