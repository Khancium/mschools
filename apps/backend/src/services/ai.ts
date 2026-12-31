import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { AppError } from "../utils/errors.js";

export interface AiFile {
  mimeType: string;
  content: Buffer;
}

export interface AiMessage {
  role: "user" | "assistant";
  text: string;
}

export interface AiRequest<T extends z.ZodType> {
  /** What the model must do. Written by us, never by users. */
  instructions: string;
  /** Written by users, so the model must treat it as information and not as orders. */
  messages: AiMessage[];
  /** Added to the last message. */
  file?: AiFile;
  schema: T;
}

/**
 * Text assistance only. The model gets no tools, so it cannot read or change anything
 * on the platform. Every answer goes to a person who decides what to do with it.
 */
export interface AiClient {
  generate<T extends z.ZodType>(request: AiRequest<T>): Promise<z.infer<T>>;
}

export function aiUnavailable(reason?: string) {
  const error = new AppError(
    503,
    "AI_UNAVAILABLE",
    "AI assistance is not available at the moment. Everything else works as usual",
  );
  // For the log. It never contains what users wrote.
  if (reason) error.cause = new Error(reason);
  return error;
}

const declined = () =>
  new AppError(422, "AI_DECLINED", "The AI service cannot help with this request");

type Content = Anthropic.Beta.BetaContentBlockParam[];

function toFileBlock({ mimeType, content }: AiFile): Content[number] {
  const data = content.toString("base64");
  if (mimeType === "image/jpeg" || mimeType === "image/png") {
    return { type: "image", source: { type: "base64", media_type: mimeType, data } };
  }
  return { type: "document", source: { type: "base64", media_type: "application/pdf", data } };
}

export function createClaudeClient(apiKey: string, model: string, baseURL?: string): AiClient {
  const client = new Anthropic({
    apiKey,
    timeout: 45_000,
    maxRetries: 1,
    ...(baseURL && { baseURL }),
  });
  return {
    async generate({ instructions, messages, file, schema }) {
      const last = messages.length - 1;
      try {
        const response = await client.beta.messages.parse({
          model,
          // Includes the model's own reasoning. The answers are short.
          max_tokens: 8000,
          // Another model answers when the first one declines a harmless request.
          betas: ["server-side-fallback-2026-07-01"],
          fallbacks: "default",
          system: instructions,
          messages: messages.map(({ role, text }, index) => ({
            role,
            content: [
              ...(file && index === last ? [toFileBlock(file)] : []),
              { type: "text" as const, text },
            ],
          })),
          output_config: { effort: "low", format: betaZodOutputFormat(schema) },
        });
        if (response.stop_reason === "refusal") throw declined();
        if (response.stop_reason !== "end_turn" || response.parsed_output === null) {
          throw aiUnavailable(`The AI service stopped: ${response.stop_reason}`);
        }
        return response.parsed_output as z.infer<typeof schema>;
      } catch (error) {
        if (error instanceof AppError) throw error;
        if (error instanceof Anthropic.APIConnectionError) {
          throw aiUnavailable("The AI service cannot be reached");
        }
        if (error instanceof Anthropic.APIError) {
          throw aiUnavailable(`The AI service answered ${error.status} ${error.type ?? ""}`);
        }
        throw aiUnavailable("The AI service sent an unusable answer");
      }
    },
  };
}
