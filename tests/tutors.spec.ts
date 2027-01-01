import { expect } from "@playwright/test";
import { ADMIN_EMAIL, TUTOR_EMAIL } from "./accounts.ts";
import { test } from "./fixtures.ts";
import { heading, registerNewUser, signIn } from "./steps.ts";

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

test("a student books and cancels a lesson in their own time zone", async ({ page, browser }) => {
  const tutor = page;
  await signIn(tutor, TUTOR_EMAIL);
  await tutor.getByRole("link", { name: "Availability" }).click();
  // One hour behind the student in Karachi. Neither zone changes its clocks.
  await tutor.getByLabel("Time zone of these times").selectOption("Asia/Dubai");
  await tutor.getByRole("button", { name: "Add times on Monday" }).click();
  const monday = tutor.getByRole("group", { name: "Monday" });
  await monday.getByLabel("From", { exact: true }).selectOption("12:00");
  await monday.getByLabel("To", { exact: true }).selectOption("10:00");
  await tutor.getByRole("button", { name: "Save availability" }).click();
  await expect(monday.getByLabel("To", { exact: true })).toHaveAttribute("aria-invalid", "true");
  await monday.getByLabel("From", { exact: true }).selectOption("10:00");
  await monday.getByLabel("To", { exact: true }).selectOption("12:00");
  await tutor.getByLabel("Break after each lesson (minutes)").fill("0");
  // Far enough ahead to cancel, whatever notice another test sets.
  await tutor.getByLabel("Shortest notice (hours)").fill("72");
  await tutor.getByRole("button", { name: "Save availability" }).click();
  await expect(tutor.getByText("Availability saved.")).toBeVisible();

  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto("/tutors/sample-tutor");
  await visitor.getByRole("link", { name: /Book 60 minutes/ }).click();
  // Depending on the time of the test run, the notice cuts off a part of the first day.
  const secondDay = await visitor.getByRole("region").nth(1).getAttribute("aria-label");
  const visitorDay = visitor.getByRole("region", { name: secondDay ?? "" });
  await visitorDay.getByRole("button", { name: "11:00" }).click();
  await expect(visitor.getByRole("heading", { name: "Sign in to book" })).toBeVisible();

  const student = await (await browser.newContext()).newPage();
  const { name } = await registerNewUser(student);
  await student.goto("/tutors/sample-tutor");
  await student.getByRole("link", { name: /Book 60 minutes/ }).click();
  await expect(student.getByText("Times are shown in Asia/Karachi.")).toBeVisible();
  const day = student.getByRole("region").nth(1);
  await expect(day.getByRole("button")).toHaveText(["11:00", "11:30", "12:00"]);
  await day.getByRole("button", { name: "11:00" }).click();
  await student.getByLabel("Message to the tutor (optional)").fill("I need help with interviews.");
  await student.getByRole("button", { name: "Confirm booking" }).click();
  await expect(
    student.getByRole("heading", { name: "Individual English lesson: Confirmed" }),
  ).toBeVisible();
  await expect(student.getByText(/11:00 to 12:00 \(Asia\/Karachi\)/)).toBeVisible();
  await expect(student.getByText("No payment has been taken.")).toBeVisible();
  await expect(student.getByText("$20.00")).toHaveCount(0);

  // The overlapping times are gone.
  await visitor.reload();
  await expect(visitorDay.getByRole("button")).toHaveText(["12:00"]);

  await tutor.getByRole("link", { name: "Lessons", exact: true }).click();
  await tutor.getByRole("row", { name }).getByRole("link").click();
  await expect(tutor.getByText("I need help with interviews.")).toBeVisible();
  await expect(tutor.getByText("$20.00")).toBeVisible();

  student.on("dialog", (dialog) => void dialog.accept());
  await student.getByLabel("Reason").selectOption({ label: "Illness" });
  await student.getByRole("button", { name: "Cancel lesson" }).click();
  await expect(student.getByRole("heading", { name: /Cancelled by the student/ })).toBeVisible();
  await visitor.reload();
  await expect(visitorDay.getByRole("button")).toHaveText(["11:00", "11:30", "12:00"]);
});

test("a day off removes lesson times, and an admin cancels a booking", async ({
  page,
  browser,
}) => {
  const student = await (await browser.newContext()).newPage();
  const { name } = await registerNewUser(student);
  await student.goto("/tutors/sample-tutor");
  await student.getByRole("link", { name: /Book 60 minutes/ }).click();
  const days = student.getByRole("region");
  const bookedDay = (await days.nth(1).getAttribute("aria-label")) ?? "";
  await days.nth(1).getByRole("button", { name: "11:00" }).click();
  await student.getByRole("button", { name: "Confirm booking" }).click();
  await expect(student.getByRole("heading", { name: /: Confirmed/ })).toBeVisible();

  const tutor = await (await browser.newContext()).newPage();
  await signIn(tutor, TUTOR_EMAIL);
  await tutor.getByRole("link", { name: "Availability" }).click();
  const [, dayNumber, month, year] = bookedDay.replace(",", "").split(" ");
  const date = new Date(`${dayNumber} ${month} ${year} UTC`).toISOString().slice(0, 10);
  await tutor.getByLabel("First day").fill(date);
  await tutor.getByRole("button", { name: "Add change" }).click();
  await expect(tutor.getByText("Off", { exact: true })).toBeVisible();
  const visitor = await (await browser.newContext()).newPage();
  await visitor.goto("/tutors/sample-tutor");
  await visitor.getByRole("link", { name: /Book 60 minutes/ }).click();
  await expect(visitor.getByRole("region").first()).toBeVisible();
  await expect(visitor.getByRole("region", { name: bookedDay })).toHaveCount(0);

  await signIn(page, ADMIN_EMAIL);
  page.on("dialog", (dialog) => void dialog.accept());
  await page.getByRole("link", { name: "Bookings", exact: true }).click();
  await page.getByLabel("Name, email or booking number").fill(name);
  await page.getByRole("button", { name: "Search" }).click();
  await expect(page.getByRole("row", { name: /Confirmed/ })).toHaveCount(1);
  await page.getByRole("row", { name }).getByRole("link").click();
  await page.getByLabel("Reason").selectOption({ label: "Platform rules" });
  await page.getByRole("button", { name: "Cancel lesson" }).click();
  await expect(page.getByRole("heading", { name: /Cancelled by an administrator/ })).toBeVisible();

  await student.reload();
  await expect(student.getByText("Platform rules")).toBeVisible();
  await expect(student.getByRole("button", { name: "Cancel lesson" })).toHaveCount(0);
});

test("a tutor publishes a course, a student completes it, and an admin hides it", async ({
  page: tutor,
  browser,
}) => {
  tutor.on("dialog", (dialog) => void dialog.accept());
  await signIn(tutor, TUTOR_EMAIL);
  await tutor.getByRole("link", { name: "My courses" }).click();
  await tutor.getByRole("button", { name: "Add a course" }).click();
  await tutor.getByRole("button", { name: "Create draft" }).click();
  await expect(tutor.getByText("Enter a title")).toBeVisible();
  await tutor.getByLabel("Course title").fill("English at work");
  await tutor.getByLabel("Course description").fill("Short lessons about meetings and email.");
  await tutor.getByLabel("Category").selectOption({ label: "Conversation" });
  await tutor.getByLabel("Language").selectOption({ label: "English" });
  await tutor.getByLabel("Level").selectOption({ label: "Intermediate" });
  await tutor.getByLabel(/What students will learn/).fill("Lead a meeting\nWrite clear email");
  await tutor.getByRole("button", { name: "Create draft" }).click();
  await expect(tutor.getByRole("heading", { name: "English at work: Draft" })).toBeVisible();

  await tutor.getByRole("button", { name: "Publish" }).click();
  await expect(tutor.getByText("A published course needs at least one lesson")).toBeVisible();
  await tutor.getByLabel("Module title").fill("Meetings");
  await tutor.getByRole("button", { name: "Add module" }).click();
  for (const [title, text] of [
    ["Agreeing", "Say **yes** politely.\n\n<b>raw html</b>"],
    ["Opening", "Welcome everyone."],
  ] as const) {
    await tutor.getByRole("button", { name: "Add a lesson to Meetings" }).click();
    await tutor.getByLabel("Lesson title").fill(title);
    await tutor.getByLabel(/^Text/).fill(text);
    if (title === "Opening") await tutor.getByLabel(/^Preview/).check();
    await tutor.getByRole("button", { name: "Create lesson" }).click();
    await expect(tutor.getByRole("button", { name: `Edit ${title}` })).toBeVisible();
  }
  await tutor.getByRole("button", { name: "Move Opening up" }).click();
  await expect(tutor.getByRole("button", { name: "Move Opening up" })).toBeDisabled();

  await tutor.getByRole("button", { name: "Edit Agreeing" }).click();
  await tutor.getByLabel("Title of the material").fill("Useful phrases");
  await tutor.getByLabel("Choose a file").setInputFiles({
    name: "phrases.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-1.7 phrases"),
  });
  await expect(tutor.getByText("Document: Useful phrases")).toBeVisible();
  await tutor.getByLabel("Type of material").selectOption({ label: "Video link" });
  await tutor.getByLabel("Title of the material").fill("A real meeting");
  await tutor.getByLabel("Web address").fill("https://video.example.com/meeting");
  await tutor.getByRole("button", { name: "Add link" }).click();
  await expect(tutor.getByText("Video link: A real meeting")).toBeVisible();
  await tutor.getByRole("button", { name: "Publish" }).click();
  await expect(tutor.getByRole("heading", { name: "English at work: Published" })).toBeVisible();

  const student = await (await browser.newContext()).newPage();
  const { name } = await registerNewUser(student);
  await student.getByRole("link", { name: "Courses", exact: true }).click();
  await student.getByLabel("Level").selectOption({ label: "Intermediate" });
  await student.getByRole("button", { name: "Search" }).click();
  await student.getByRole("link", { name: "English at work" }).click();
  await expect(heading(student, "English at work")).toBeVisible();
  await expect(student.getByRole("link", { name: "Agreeing" })).toHaveCount(0);
  await student.getByRole("link", { name: "Opening (preview)" }).click();
  await expect(student.getByText("Welcome everyone.")).toBeVisible();
  await student.getByRole("link", { name: "English at work" }).click();
  await student.getByRole("button", { name: "Enrol" }).click();
  await expect(student.getByText("0 of 2 lessons completed")).toBeVisible();

  await student.getByRole("link", { name: "Opening" }).first().click();
  await student.getByRole("button", { name: "Mark as completed" }).click();
  await expect(student.getByRole("button", { name: "Mark as not completed" })).toBeVisible();
  await student.getByRole("link", { name: "Next lesson: Agreeing" }).click();
  await expect(student.locator("strong", { hasText: "yes" })).toBeVisible();
  await expect(student.locator("b")).toHaveCount(0);
  const download = student.waitForEvent("download");
  await student.getByRole("button", { name: "Download Useful phrases" }).click();
  expect((await download).suggestedFilename()).toBe("Useful phrases.pdf");
  await student.getByRole("button", { name: "Mark as completed" }).click();
  await student.getByRole("link", { name: "English at work" }).click();
  await expect(student.getByText("You have completed this course.")).toBeVisible();

  await tutor.reload();
  const row = tutor.getByRole("row", { name });
  await expect(row).toContainText("2 of 2");
  await expect(row).toContainText("Completed");

  const admin = await (await browser.newContext()).newPage();
  await signIn(admin, ADMIN_EMAIL);
  await admin.getByRole("link", { name: "All courses" }).click();
  await admin.getByRole("link", { name: "English at work" }).click();
  await admin.getByLabel("Reason").fill("Contains copied text");
  await admin.getByRole("button", { name: "Hide course" }).click();
  await expect(admin.getByRole("button", { name: "Show course again" })).toBeVisible();
  await tutor.reload();
  await expect(tutor.getByText("Contains copied text")).toBeVisible();
  // Lists stay fresh for 30 seconds, so load the page again.
  await student.goto("/learning");
  await expect(student.getByText("This course is not available at the moment.")).toBeVisible();
});
