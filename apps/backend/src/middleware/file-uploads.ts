import { AVATAR_MIME_TYPES, DOCUMENT_MIME_TYPES } from "@mschools/constants";
import type { FastifyInstance } from "fastify";

/** Files are sent as the raw request body. Each route sets its own bodyLimit. */
export function acceptFiles(app: FastifyInstance) {
  app.addContentTypeParser(
    [...new Set([...DOCUMENT_MIME_TYPES, ...AVATAR_MIME_TYPES])],
    { parseAs: "buffer" },
    (_request, body, done) => done(null, body),
  );
}
