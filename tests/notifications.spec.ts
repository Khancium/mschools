import { expect } from "@playwright/test";
import { ADMIN_EMAIL } from "./accounts.ts";
import { test } from "./fixtures.ts";
import { heading, registerNewUser, signIn } from "./steps.ts";

test("a user reads notifications, chooses emails and receives an announcement", async ({
  page,
  browser,
}) => {
  await registerNewUser(page);
  await page.getByRole("link", { name: "Notifications (1)" }).click();
  await expect(page.getByRole("heading", { name: "Welcome to mschools (unread)" })).toBeVisible();
  await page.getByRole("button", { name: "Mark as read" }).click();
  await expect(page.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
  await page.getByLabel("Show").selectOption("unread");
  await expect(page.getByText("No notifications.")).toBeVisible();

  await page.getByRole("link", { name: "Profile" }).click();
  await page.getByLabel("Announcements").uncheck();
  await expect(page.getByText("Email settings saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("Announcements")).not.toBeChecked();
  await expect(page.getByLabel("Lessons and reminders")).toBeChecked();

  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, ADMIN_EMAIL);
  await admin.getByRole("link", { name: "Announcements" }).click();
  await expect(heading(admin, "Announcements")).toBeVisible();
  await admin.getByRole("button", { name: "Send announcement" }).click();
  await expect(admin.getByText("Enter a title")).toBeVisible();
  await admin.getByLabel("Title").fill("Planned maintenance");
  await admin.getByLabel("Message").fill("mschools is unavailable on Sunday from 02:00 UTC.");
  admin.on("dialog", (dialog) => void dialog.accept());
  await admin.getByRole("button", { name: "Send announcement" }).click();
  await expect(admin.getByText(/^Sent\. Recipients: \d+\.$/)).toBeVisible();

  await page.goto("/notifications");
  await expect(page.getByText("Planned maintenance")).toBeVisible();
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByRole("button", { name: "Mark all as read" })).toBeDisabled();
});
