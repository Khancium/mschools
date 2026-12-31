import { expect, it } from "vitest";
import { createDatabase } from "../client.ts";

it.each(["", "?sslmode=disable", "?sslmode=prefer"])(
  "refuses an unencrypted remote connection %j",
  (query) => {
    expect(() => createDatabase(`postgres://u:p@db.example.com/x${query}`)).toThrow(/sslmode/);
  },
);
