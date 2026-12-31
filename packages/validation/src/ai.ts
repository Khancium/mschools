import { z } from "zod";

export const cvSummaryInputSchema = z.strictObject({ applicationId: z.uuid() });

/** The texts as they are in the form, saved or not. */
export const profileSuggestionInputSchema = z
  .strictObject({
    headline: z.string().trim().max(120),
    biography: z.string().trim().max(5000),
    methodology: z.string().trim().max(5000),
    wish: z.string().trim().max(500),
  })
  .refine(({ biography, methodology }) => `${biography}${methodology}`.length >= 20, {
    error: "Write a few words about yourself first",
    path: ["biography"],
  });
export type ProfileSuggestionInput = z.infer<typeof profileSuggestionInputSchema>;

export const recommendationInputSchema = z.strictObject({
  goal: z.string().trim().min(10, "Describe what you want to learn").max(1000),
});

export const assistantInputSchema = z.strictObject({
  messages: z
    .array(
      z.strictObject({
        role: z.enum(["user", "assistant"]),
        text: z.string().trim().min(1, "Enter a question").max(2000),
      }),
    )
    .min(1)
    .max(20),
});
export type AssistantInput = z.infer<typeof assistantInputSchema>;
