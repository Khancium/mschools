import { randomUUID } from "node:crypto";
import { expect, type Page, test } from "@playwright/test";
import { ADMIN_EMAIL, PASSWORD, STUDENT_EMAIL, SUPER_ADMIN_EMAIL } from "./accounts.ts";

async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });

async function registerNewUser(page: Page) {
  const name = `Person ${randomUUID().slice(0, 8)}`;
  const email = `${name.replace(" ", ".").toLowerCase()}@example.com`;
  await page.goto("/register");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByLabel("Full name").fill(name);
  await page.getByLabel("Country").selectOption({ label: "Pakistan" });
  await expect(page.getByLabel("Time zone")).toHaveValue("Asia/Karachi");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(heading(page, "Dashboard")).toBeVisible();
  return { name, email };
}

test("registers, edits the profile, changes the password and signs back in", async ({ page }) => {
  const { name, email } = await registerNewUser(page);
  await expect(page.getByText("Upcoming lessons")).toBeVisible();
  await expect(page.getByRole("link", { name: "Users" })).toHaveCount(0);

  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.getByLabel("Full name")).toHaveValue(name);
  await page.getByLabel("City (optional)").fill("Lahore");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();

  await page.getByLabel("Current password").fill("wrong-password");
  await page.getByLabel("New password").fill("a-new-password");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("This password is not correct")).toBeVisible();
  await page.getByLabel("Current password").fill(PASSWORD);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Password changed.")).toBeVisible();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(heading(page, "Sign in")).toBeVisible();
  await signIn(page, email, "a-new-password");
  await page.getByRole("link", { name: "Profile" }).click();
  await expect(page.getByLabel("City (optional)")).toHaveValue("Lahore");
});

test("deletes an account", async ({ page }) => {
  const { email } = await registerNewUser(page);
  await page.getByRole("link", { name: "Profile" }).click();
  const button = page.getByRole("button", { name: "Delete my account" });
  await expect(button).toBeDisabled();
  await page.getByLabel('Type "DELETE" to confirm').fill("DELETE");
  await button.click();
  await expect(heading(page, "Sign in")).toBeVisible();
  await signIn(page, email);
  await expect(page.getByText("Invalid login credentials")).toBeVisible();
});

test("validates the registration form", async ({ page }) => {
  await page.goto("/register");
  await page.getByLabel("Password").fill("short");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByText("Enter your email address")).toBeVisible();
  await expect(page.getByText("Use at least 8 characters")).toBeVisible();
  await expect(page.getByText("Choose a country", { exact: true }).last()).toBeVisible();
});

test("sends signed-out visitors to sign in", async ({ page }) => {
  await page.goto("/profile");
  await expect(heading(page, "Sign in")).toBeVisible();
});

test("keeps ordinary users out of administration", async ({ page }) => {
  await signIn(page, STUDENT_EMAIL);
  await expect(heading(page, "Dashboard")).toBeVisible();
  await page.goto("/admin/users");
  await expect(page.getByText("You do not have access to this page.")).toBeVisible();
});

test("an admin suspends and reactivates a user but cannot change roles", async ({
  page,
  browser,
}) => {
  const userPage = await (await browser.newContext()).newPage();
  const { name } = await registerNewUser(userPage);

  await signIn(page, ADMIN_EMAIL);
  await page.getByRole("link", { name: "Users" }).click();
  await page.getByLabel("Name or email").fill(name);
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("link", { name }).click();
  await expect(page.getByRole("heading", { name })).toBeVisible();
  await expect(page.getByRole("button", { name: /Grant/ })).toHaveCount(0);

  await page.getByLabel("Reason for suspension").fill("Repeated abuse");
  await page.getByRole("button", { name: "Suspend account" }).click();
  await expect(page.getByText("Repeated abuse")).toBeVisible();
  await userPage.reload();
  await expect(userPage.getByText("This account is not active.")).toBeVisible();

  await page.getByRole("button", { name: "Reactivate account" }).click();
  await expect(page.getByRole("button", { name: "Suspend account" })).toBeVisible();
  await userPage.reload();
  await expect(heading(userPage, "Dashboard")).toBeVisible();
});

test("a superadmin grants the admin role", async ({ page, browser }) => {
  const userPage = await (await browser.newContext()).newPage();
  const { name } = await registerNewUser(userPage);

  await signIn(page, SUPER_ADMIN_EMAIL);
  await page.getByRole("link", { name: "Users" }).click();
  await page.getByLabel("Name or email").fill(name);
  await page.getByRole("button", { name: "Search" }).click();
  await page.getByRole("link", { name }).click();
  page.on("dialog", (dialog) => void dialog.accept());
  await page.getByRole("button", { name: "Grant Admin", exact: true }).click();
  await expect(page.getByRole("button", { name: "Remove Admin", exact: true })).toBeVisible();

  await userPage.reload();
  await expect(userPage.getByRole("link", { name: "Users" })).toBeVisible();
});
