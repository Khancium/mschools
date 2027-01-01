import { expect, test as base } from "@playwright/test";

/** Fails a test when the page needs something that its Content-Security-Policy blocks. */
export const test = base.extend({
  context: async ({ context }, use) => {
    const blocked: string[] = [];
    context.on("console", (message) => {
      if (message.text().includes("Content Security Policy")) blocked.push(message.text());
    });
    await use(context);
    expect(blocked).toEqual([]);
  },
});
