import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { DrizzleQueryError } from "drizzle-orm/errors";
import { expect, it } from "vitest";
import { createErrorReporter, serializeError, withoutValues } from "./error-reporting.js";

const failedQuery = () =>
  new DrizzleQueryError(
    'insert into "users" values ($1)',
    ["person@example.com"],
    Object.assign(new Error("duplicate key value"), {
      code: "23505",
      constraint: "users_email_key",
      detail: "Key (email)=(person@example.com) already exists.",
    }),
  );

it("keeps what explains an error, and drops the values", () => {
  const log = serializeError(failedQuery());
  expect(log).toMatchObject({
    type: "DrizzleQueryError",
    message: 'Failed query: insert into "users" values ($1)',
    cause: { code: "23505", constraint: "users_email_key" },
  });
  expect(JSON.stringify(log)).toContain("error-reporting.test.ts");
  expect(JSON.stringify(log)).not.toContain("person@");
  expect(withoutValues("person@example.com").message).not.toContain("person@");
});

it("sends reports to Sentry without values", async () => {
  let received = "";
  const server = createServer(async (request, response) => {
    for await (const chunk of request) received += String(chunk);
    response.end("{}");
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  const reporter = createErrorReporter(`http://key@127.0.0.1:${port}/1`, "test");
  reporter.report(failedQuery(), { requestId: "req-1", method: "POST", route: "/users/:id" });
  await reporter.close();
  server.close();
  expect(received).toContain("Failed query");
  expect(received).toContain("/users/:id");
  expect(received).toContain("23505");
  expect(received).not.toContain("person@");
});
