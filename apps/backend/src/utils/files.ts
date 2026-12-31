import { randomUUID } from "node:crypto";
import { AppError } from "./errors.js";

const SIGNATURES: Record<string, { extension: string; matches: (content: Buffer) => boolean }> = {
  "application/pdf": {
    extension: "pdf",
    matches: (content) => content.subarray(0, 5).toString("latin1") === "%PDF-",
  },
  "image/jpeg": {
    extension: "jpg",
    matches: (content) => content.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])),
  },
  "image/png": {
    extension: "png",
    matches: (content) => content.subarray(0, 8).toString("latin1") === "\x89PNG\r\n\x1a\n",
  },
  "audio/mpeg": {
    extension: "mp3",
    // An ID3 tag, or the first audio frame.
    matches: (content) =>
      content.subarray(0, 3).toString("latin1") === "ID3" ||
      (content[0] === 0xff && (content[1]! & 0xe0) === 0xe0),
  },
  "audio/wav": {
    extension: "wav",
    matches: (content) =>
      content.subarray(0, 4).toString("latin1") === "RIFF" &&
      content.subarray(8, 12).toString("latin1") === "WAVE",
  },
  "image/webp": {
    extension: "webp",
    matches: (content) =>
      content.subarray(0, 4).toString("latin1") === "RIFF" &&
      content.subarray(8, 12).toString("latin1") === "WEBP",
  },
};

/** Checks the content itself, because clients choose the name and declared type. */
export function checkFile(body: unknown, mimeType: string | undefined, allowed: readonly string[]) {
  const type = mimeType?.split(";")[0]?.trim().toLowerCase() ?? "";
  const signature = allowed.includes(type) ? SIGNATURES[type] : undefined;
  if (!signature || !Buffer.isBuffer(body) || !signature.matches(body)) {
    throw new AppError(
      400,
      "INVALID_FILE",
      "This file type is not supported, or the file is damaged",
    );
  }
  return { content: body, mimeType: type, name: `${randomUUID()}.${signature.extension}` };
}
