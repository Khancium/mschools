import { expect, type Page, test } from "@playwright/test";
import { ADMIN_EMAIL, SUPER_ADMIN_EMAIL } from "./accounts.ts";
import { heading, registerNewUser, signIn } from "./steps.ts";

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64",
);
const CV = {
  name: "my cv.pdf",
  mimeType: "application/pdf",
  buffer: Buffer.from("%PDF-1.4\n%%EOF\n"),
};

const next = (page: Page) => page.getByRole("button", { name: "Continue" }).click();
const stepTitle = (page: Page, name: string) => page.getByRole("heading", { level: 2, name });

async function apply(page: Page) {
  await page.getByRole("link", { name: "Become a tutor" }).click();
  await page.getByRole("button", { name: "Start application" }).click();

  await page.getByLabel("Date of birth").fill("1990-05-01");
  await page.getByLabel("City").fill("Lahore");
  await page.getByLabel("Phone").fill("+923001234567");
  await next(page);

  await page.getByRole("button", { name: "Add a language you teach" }).click();
  await page.getByLabel("Language taught").selectOption({ index: 1 });
  await page.getByRole("button", { name: "Add a language you speak" }).click();
  await page.getByLabel("Language spoken").selectOption({ index: 1 });
  await page.getByRole("group", { name: "Specializations" }).getByRole("checkbox").first().check();
  await page.getByLabel("Adults").check();
  await page.getByLabel("Years of teaching experience").fill("5");
  await page
    .getByLabel("Teaching methodology")
    .fill("Conversation first, with short grammar explanations and regular review.");
  await next(page);

  // The draft survives a reload.
  await expect(stepTitle(page, "Education")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("City")).toHaveValue("Lahore");
  await page.getByRole("button", { name: "3. Education" }).click();

  await page.getByRole("button", { name: "Add a qualification" }).click();
  await page.getByLabel("Title").fill("BA Linguistics");
  await page.getByLabel("Institution").fill("Punjab University");
  await next(page);

  await page.getByLabel("Upload file").setInputFiles(CV);
  await expect(page.getByRole("button", { name: "Remove my cv.pdf" })).toBeVisible();
  await next(page);

  await page.getByLabel("Teaching format").selectOption("INDIVIDUAL");
  await page.getByLabel("60 minutes").check();
  await page
    .getByLabel("Biography for students")
    .fill("I have taught adults for five years and enjoy helping people speak with confidence.");
  await page.getByRole("button", { name: "Submit application" }).click();
  await expect(page.getByRole("heading", { name: /Waiting for review/ })).toBeVisible();
}

async function openReview(page: Page, name: string) {
  await page.getByRole("link", { name: "Applications", exact: true }).click();
  await page.getByLabel("Name or email").fill(name);
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("link", { name }).click();
  await page.getByRole("button", { name: "Start review" }).click();
  await expect(page.getByRole("button", { name: "Approve" })).toBeVisible();
}

test("an application is questioned, answered and approved", async ({ page, browser }) => {
  const applicant = await (await browser.newContext()).newPage();
  const { name } = await registerNewUser(applicant);
  await apply(applicant);

  await signIn(page, ADMIN_EMAIL);
  await openReview(page, name);
  page.on("dialog", (dialog) => void dialog.accept());

  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "Download my cv.pdf" }).click();
  expect((await download).suggestedFilename()).toBe("my cv.pdf");

  await page.getByRole("button", { name: "Summarize the CV" }).click();
  await expect(page.getByText("The year of the degree is missing")).toBeVisible();

  await page.getByLabel("New note").fill("Internal remark");
  await page.getByRole("button", { name: "Add note" }).click();
  await expect(page.getByRole("listitem").filter({ hasText: "Internal remark" })).toBeVisible();
  await page.getByLabel("Question or rejection reason").fill("Where did you teach?");
  await page.getByRole("button", { name: "Ask for information" }).click();
  await expect(page.getByText("Waiting for an answer.")).toBeVisible();

  await applicant.reload();
  await expect(applicant.getByText("Where did you teach?")).toBeVisible();
  await expect(applicant.getByText("Internal remark")).toHaveCount(0);
  await applicant.getByLabel("Your answer").fill("At a language school in Lahore.");
  await applicant.getByRole("button", { name: "Send answer" }).click();
  await expect(applicant.getByText("We need more information")).toHaveCount(0);

  await page.reload();
  await expect(page.getByText("At a language school in Lahore.")).toBeVisible();
  await page.getByRole("button", { name: "Approve" }).click();
  await expect(page.getByRole("heading", { name: `${name}: Approved` })).toBeVisible();

  await applicant.reload();
  await expect(applicant.getByText("You are now a tutor.")).toBeVisible();
  await expect(applicant.getByRole("link", { name: "Become a tutor" })).toHaveCount(0);
});

test("a rejected applicant sees the reason and can apply again", async ({ page, browser }) => {
  const applicant = await (await browser.newContext()).newPage();
  const { name } = await registerNewUser(applicant);
  await apply(applicant);

  await signIn(page, ADMIN_EMAIL);
  await openReview(page, name);
  page.on("dialog", (dialog) => void dialog.accept());
  await page.getByLabel("Question or rejection reason").fill("The certificate is missing");
  await page.getByRole("button", { name: "Reject" }).click();
  await expect(page.getByRole("heading", { name: `${name}: Rejected` })).toBeVisible();

  await applicant.reload();
  await expect(applicant.getByText("The certificate is missing")).toBeVisible();
  await applicant.getByRole("button", { name: "Start application" }).click();
  await expect(applicant.getByLabel("Date of birth")).toBeVisible();
});

test("an incomplete application cannot be submitted", async ({ page }) => {
  await registerNewUser(page);
  await page.getByRole("link", { name: "Become a tutor" }).click();
  await page.getByRole("button", { name: "Start application" }).click();
  await page.getByRole("button", { name: "5. Preferences" }).click();
  await page.getByRole("button", { name: "Submit application" }).click();
  await expect(page.getByText("Some information is missing.", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "4. Documents (incomplete)" }).click();
  await expect(page.getByText("Upload your CV")).toBeVisible();
});

test("changes and removes the profile picture", async ({ page }) => {
  const { name } = await registerNewUser(page);
  await page.getByRole("link", { name: "Profile" }).click();
  await page
    .getByLabel("Upload picture")
    .setInputFiles({ name: "me.png", mimeType: "image/png", buffer: PNG });
  const picture = page.getByRole("img", { name: `Picture of ${name}` });
  await expect(picture).toBeVisible();
  await expect.poll(() => picture.evaluate((img: HTMLImageElement) => img.naturalWidth)).toBe(512);
  await page.getByRole("button", { name: "Remove", exact: true }).click();
  await expect(picture).toHaveCount(0);
});

test("a superadmin changes a setting and finds it in the audit log", async ({ page }) => {
  await signIn(page, SUPER_ADMIN_EMAIL);
  await page.getByRole("link", { name: "Admin", exact: true }).click();
  await expect(heading(page, "Administration")).toBeVisible();
  await expect(page.getByText("Applications waiting")).toBeVisible();

  await page.getByRole("link", { name: "Settings" }).click();
  await page.getByLabel("Cancellation notice (hours)").fill("36");
  await page
    .locator("section", { hasText: "Cancellation notice" })
    .getByRole("button", { name: "Save" })
    .click();
  await expect(page.getByText("Saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Cancellation notice (hours)")).toHaveValue("36");

  await page.getByRole("link", { name: "Audit log" }).click();
  await page.getByLabel(/^Action/).fill("setting");
  await page.getByRole("button", { name: "Search" }).click();
  await expect(
    page.getByRole("cell", { name: /booking.cancellation_notice_minutes/ }).first(),
  ).toBeVisible();
});
