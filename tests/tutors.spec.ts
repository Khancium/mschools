import { expect, test } from "@playwright/test";
import { ADMIN_EMAIL, TUTOR_EMAIL } from "./accounts.ts";
import { heading, signIn } from "./steps.ts";

// One tutor is shared, so these journeys run in order.
test.describe.configure({ mode: "serial" });

test("a tutor publishes a profile and a service that visitors find", async ({ page, browser }) => {
  await signIn(page, TUTOR_EMAIL);
  await page.getByRole("link", { name: "Tutor profile" }).click();
  await page.getByRole("button", { name: "Save tutor profile" }).click();
  await expect(page.getByText("Some information is missing.")).toBeVisible();

  await page.getByLabel("Headline (optional)").fill("English that you will actually use");
  await page
    .getByLabel("Biography")
    .fill("I have taught adults for five years and enjoy helping people speak with confidence.");
  await page.getByRole("button", { name: "Add a language you teach" }).click();
  await page.getByLabel("Language taught").selectOption({ label: "English" });
  await page.getByRole("button", { name: "Add a language you speak" }).click();
  await page.getByLabel("Language spoken").selectOption({ label: "Urdu" });
  await page.getByRole("group", { name: "Specializations" }).getByLabel("Business").check();
  await page.getByLabel("Years of teaching experience").fill("5");
  await page.getByLabel("Teaching methodology").fill("Conversation first, then short reviews.");
  await page.getByRole("button", { name: "Add a qualification" }).click();
  await page.getByLabel("Title").fill("Private diploma");
  await page.getByLabel("Institution").fill("Some School");
  await page.getByLabel("Show on the public profile").uncheck();
  await page.getByRole("button", { name: "Save tutor profile" }).click();
  await expect(page.getByText("Tutor profile saved.")).toBeVisible();

  await page.getByRole("link", { name: "Services" }).click();
  await page.getByRole("button", { name: "Add a service" }).click();
  await page.getByLabel("Title").fill("Business English");
  await page.getByLabel("Category").selectOption({ label: "Specialized instruction" });
  await page.getByLabel("Description").fill("Meetings, email and presentations in English.");
  await page.getByLabel("45 minutes").check();
  await page.getByLabel("Price for 45 min").fill("19,99");
  await page.getByRole("button", { name: "Save service" }).click();
  await expect(page.getByText("Enter a price")).toBeVisible();
  await page.getByLabel("Price for 45 min").fill("19.99");
  await expect(page.getByText("Students pay $22.99")).toBeVisible();
  await page.getByRole("button", { name: "Save service" }).click();
  await expect(page.getByText("you receive $19.99, students pay $22.99")).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto("/");
  await visitor.getByRole("link", { name: "Find a tutor" }).click();
  await visitor.getByLabel("Language").selectOption({ label: "English" });
  await visitor.getByLabel("Specialization").selectOption({ label: "Business" });
  await visitor.getByRole("button", { name: "Search" }).click();
  await visitor.getByRole("link", { name: "Sample Tutor" }).click();
  await expect(heading(visitor, "Sample Tutor")).toBeVisible();
  await expect(visitor).toHaveTitle("Sample Tutor | mschools");
  await expect(visitor.getByText("45 minutes: $22.99")).toBeVisible();
  // The sample service costs $20 before the markup.
  await expect(visitor.getByText("60 minutes: $23.00")).toBeVisible();
  await expect(visitor.getByText("Private diploma")).toHaveCount(0);
  await expect(visitor.getByText("19.99")).toHaveCount(0);
});

test("a tutor edits and deletes a service, and hides the profile", async ({ page }) => {
  await signIn(page, TUTOR_EMAIL);
  page.on("dialog", (dialog) => void dialog.accept());
  await page.getByRole("link", { name: "Services" }).click();
  await page.getByRole("button", { name: "Edit Business English" }).click();
  await expect(page.getByLabel("Price for 45 min")).toHaveValue("19.99");
  await page.getByLabel("15 minutes").check();
  await page.getByLabel("Price for 15 min").fill("0");
  await expect(page.getByText("Free trial", { exact: true })).toBeVisible();
  await page.getByLabel("Price for 45 min").fill("0");
  await page.getByRole("button", { name: "Save service" }).click();
  await expect(page.getByText("Only a trial of up to 30 minutes can be free")).toBeVisible();
  await page.getByLabel("Price for 45 min").fill("30");
  await page.getByRole("button", { name: "Save service" }).click();
  await expect(page.getByText("you receive $30.00, students pay $34.50")).toBeVisible();
  await expect(page.getByText("15 minutes: free trial")).toBeVisible();
  await page.getByRole("button", { name: "Delete Business English" }).click();
  await expect(page.getByRole("heading", { name: "Business English" })).toHaveCount(0);

  await page.getByRole("link", { name: "Tutor profile" }).click();
  await page.getByRole("button", { name: "Hide profile" }).click();
  await expect(page.getByRole("heading", { name: "Sample Tutor: Hidden" })).toBeVisible();
  const response = await page.request.get("/tutors/sample-tutor");
  expect(response.status()).toBe(404);
  await page.getByRole("button", { name: "Show profile" }).click();
  await page.getByRole("link", { name: "View public profile" }).click();
  await expect(heading(page, "Sample Tutor")).toBeVisible();
});

test("an admin suspends a tutor profile", async ({ page, browser }) => {
  const tutor = await (await browser.newContext()).newPage();
  await signIn(tutor, TUTOR_EMAIL);

  await signIn(page, ADMIN_EMAIL);
  page.on("dialog", (dialog) => void dialog.accept());
  await page.getByRole("link", { name: "Users" }).click();
  await page.getByLabel("Name or email").fill("Sample Tutor");
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("link", { name: "Sample Tutor" }).click();
  await page.getByRole("link", { name: "Manage tutor profile and services" }).click();
  await page.getByRole("button", { name: "Suspend profile" }).click();
  await expect(page.getByRole("heading", { name: "Sample Tutor: Suspended" })).toBeVisible();

  await tutor.getByRole("link", { name: "Tutor profile" }).click();
  await expect(tutor.getByRole("heading", { name: "Sample Tutor: Suspended" })).toBeVisible();
  await expect(tutor.getByRole("button", { name: /Show profile|End suspension/ })).toHaveCount(0);

  await page.getByRole("button", { name: "End suspension" }).click();
  await expect(page.getByRole("heading", { name: "Sample Tutor: Visible" })).toBeVisible();
});
