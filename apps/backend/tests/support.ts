import type { FileStorage } from "../src/services/file-storage.js";

/** Keeps files in memory. The keys are "bucket/path". */
export function createMemoryStorage() {
  const files = new Map<string, Buffer>();
  const storage: FileStorage = {
    upload: async (bucket, path, content) => void files.set(`${bucket}/${path}`, content),
    download: async (bucket, path) => {
      const file = files.get(`${bucket}/${path}`);
      if (!file) throw new Error("No such file");
      return file;
    },
    signedUrl: async (bucket, path, seconds, downloadAs) => {
      if (!files.has(`${bucket}/${path}`)) throw new Error("No such file");
      return `https://files.test/${bucket}/${path}?expires=${seconds}&download=${downloadAs ?? ""}`;
    },
    signedUrls: async (bucket, paths, seconds) =>
      new Map(
        paths
          .filter((path) => files.has(`${bucket}/${path}`))
          .map((path) => [path, `https://files.test/${bucket}/${path}?expires=${seconds}`]),
      ),
    remove: async (bucket, paths) => {
      for (const path of paths) files.delete(`${bucket}/${path}`);
    },
  };
  return { files, storage };
}
