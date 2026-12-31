import { createServer } from "node:http";
import { AI_PORT } from "./ports.ts";

/** Answers in the place of the Claude API, depending on the shape that is asked for. */
const answers: Record<string, object> = {
  unclear: {
    summary: "An experienced language teacher.",
    experience: ["Teacher, Lahore, 2015 to 2020"],
    qualifications: ["BA Linguistics"],
    languages: ["Urdu, native"],
    unclear: ["The year of the degree is missing"],
  },
  headline: {
    headline: "Clear lessons for busy people",
    biography: "I help adults to speak with confidence in lessons that fit into a busy week.",
    methodology: "We start with a conversation and end with a short review.",
  },
  matches: { matches: [{ candidate: 1, reason: "Teaches what you are looking for." }] },
  answer: { answer: "Open the lesson under Lessons and choose to cancel." },
};

export async function startAiStub() {
  const server = createServer(async (request, response) => {
    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const { model, output_config: output } = JSON.parse(Buffer.concat(chunks).toString());
    const key = Object.keys(answers).find((name) => name in output.format.schema.properties)!;
    response.setHeader("content-type", "application/json");
    response.end(
      JSON.stringify({
        id: "msg_e2e",
        type: "message",
        role: "assistant",
        model,
        content: [{ type: "text", text: JSON.stringify(answers[key]) }],
        stop_reason: "end_turn",
        stop_sequence: null,
        usage: { input_tokens: 1, output_tokens: 1 },
      }),
    );
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject).listen(AI_PORT, resolve);
  });
  return () => {
    server.closeAllConnections();
    server.close();
  };
}
