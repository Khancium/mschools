import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { afterEach, expect, it } from "vitest";
import { z } from "zod";
import { type AiClient, createClaudeClient } from "./ai.js";

let close = () => {};
afterEach(() => close());

interface Received {
  headers: NodeJS.Dict<string | string[]>;
  body: Record<string, unknown>;
}

/** The real SDK talks to a local server that gives a fixed reply. */
async function connect(status: number, reply: object) {
  const requests: Received[] = [];
  const server = createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += String(chunk);
    requests.push({ headers: request.headers, body: JSON.parse(text) });
    response.writeHead(status, { "content-type": "application/json" });
    response.end(JSON.stringify(reply));
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  close = () => {
    server.closeAllConnections();
    server.close();
  };
  const { port } = server.address() as AddressInfo;
  return { requests, ai: createClaudeClient("test-key", "a-model", `http://127.0.0.1:${port}`) };
}

const message = (text: string, stopReason = "end_turn") => ({
  id: "msg_1",
  type: "message",
  role: "assistant",
  model: "a-model",
  content: text ? [{ type: "text", text }] : [],
  stop_reason: stopReason,
  stop_sequence: null,
  usage: { input_tokens: 1, output_tokens: 1 },
});

const ask = (ai: AiClient) =>
  ai.generate({
    instructions: "Rules",
    messages: [{ role: "user", text: "Private words" }],
    file: { mimeType: "application/pdf", content: Buffer.from("%PDF") },
    schema: z.object({ answer: z.string() }),
  });

it("sends the file before the text, without any tools", async () => {
  const { ai, requests } = await connect(200, message('{"answer":"Yes"}'));
  expect(await ask(ai)).toEqual({ answer: "Yes" });
  const { body } = requests[0]!;
  expect(body).toMatchObject({ model: "a-model", system: "Rules" });
  expect(body.tools).toBeUndefined();
  expect(body.messages).toEqual([
    {
      role: "user",
      content: [
        {
          type: "document",
          source: { type: "base64", media_type: "application/pdf", data: "JVBERg==" },
        },
        { type: "text", text: "Private words" },
      ],
    },
  ]);
});

it.each([
  ["a cut-off answer", 200, message('{"answer":"Ye', "max_tokens")],
  ["an answer in the wrong shape", 200, message('{"other":1}')],
  ["an answer that never fits the schema", 200, message("", "schema_enforcement_failed")],
  ["a wrong key", 401, { type: "error", error: { type: "authentication_error", message: "x" } }],
])("reports %s as unavailable, without user text in the log", async (_name, status, reply) => {
  const { ai } = await connect(status, reply);
  const error = await ask(ai).catch((caught: unknown) => caught);
  expect(error).toMatchObject({ statusCode: 503, code: "AI_UNAVAILABLE" });
  expect(String((error as Error).cause)).not.toMatch(/Private|test-key/);
});

it("reports a refusal", async () => {
  const { ai } = await connect(200, message("", "refusal"));
  await expect(ask(ai)).rejects.toMatchObject({ statusCode: 422, code: "AI_DECLINED" });
});

it("reports an unreachable service", async () => {
  const ai = createClaudeClient("test-key", "a-model", "http://127.0.0.1:9");
  await expect(ask(ai)).rejects.toMatchObject({ code: "AI_UNAVAILABLE" });
});
