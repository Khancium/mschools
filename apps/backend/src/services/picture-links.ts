import type { FastifyBaseLogger } from "fastify";
import type { Bucket, FileStorage } from "./file-storage.js";

const SECONDS = 3600;

/**
 * Temporary links to pictures, by path. Pages stay usable, without pictures,
 * when file storage is unavailable.
 */
export async function linkPictures(
  storage: FileStorage,
  log: FastifyBaseLogger,
  bucket: Bucket,
  paths: (string | null)[],
): Promise<(path: string | null) => string | null> {
  const known = paths.filter((path) => path !== null);
  const links = await storage.signedUrls(bucket, known, SECONDS).catch((error: unknown) => {
    log.error(error, "Pictures could not be linked");
    return new Map<string, string>();
  });
  return (path) => (path && links.get(path)) || null;
}
