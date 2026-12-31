import {
  AVATAR_MIME_TYPES,
  COURSE_FILE_MIME_TYPES,
  MAX_COURSE_FILE_BYTES,
  DOCUMENT_MIME_TYPES,
  MAX_AVATAR_BYTES,
  MAX_DOCUMENT_BYTES,
} from "@mschools/constants";
import { supabaseHeaders } from "./supabase-headers.js";

/** Every bucket is private. Files are reachable only through signed links. */
export const BUCKETS = {
  "tutor-documents": { maxBytes: MAX_DOCUMENT_BYTES, mimeTypes: DOCUMENT_MIME_TYPES },
  avatars: { maxBytes: MAX_AVATAR_BYTES, mimeTypes: AVATAR_MIME_TYPES },
  "course-files": {
    maxBytes: MAX_COURSE_FILE_BYTES,
    mimeTypes: [...new Set(Object.values(COURSE_FILE_MIME_TYPES).flat())],
  },
} as const;
export type Bucket = keyof typeof BUCKETS;

export interface FileStorage {
  upload(bucket: Bucket, path: string, content: Buffer, mimeType: string): Promise<void>;
  download(bucket: Bucket, path: string): Promise<Buffer>;
  /** With a download name, the browser saves the file instead of displaying it. */
  signedUrl(bucket: Bucket, path: string, seconds: number, downloadAs?: string): Promise<string>;
  /** Links to several files in one call, by path. Missing files are left out. */
  signedUrls(bucket: Bucket, paths: string[], seconds: number): Promise<Map<string, string>>;
  /** Succeeds for files that are already gone. */
  remove(bucket: Bucket, paths: string[]): Promise<void>;
}

export function createSupabaseStorage(
  supabaseUrl: string,
  secretKey: string,
): FileStorage & { ensureBuckets(): Promise<void> } {
  async function send(method: string, path: string, body?: object | Buffer, mimeType?: string) {
    const isFile = Buffer.isBuffer(body);
    const response = await fetch(new URL(`/storage/v1${path}`, supabaseUrl), {
      method,
      headers: {
        ...supabaseHeaders(secretKey),
        ...(body && { "content-type": isFile ? mimeType! : "application/json" }),
      },
      ...(body && { body: isFile ? new Uint8Array(body) : JSON.stringify(body) }),
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) {
      const reason = (await response.text()).slice(0, 200);
      throw new Error(`Storage ${method} failed (${response.status}): ${reason}`);
    }
    return response;
  }
  const call = async (...input: Parameters<typeof send>): Promise<unknown> =>
    (await send(...input)).json();

  return {
    async upload(bucket, path, content, mimeType) {
      await call("POST", `/object/${bucket}/${path}`, content, mimeType);
    },
    async download(bucket, path) {
      const response = await send("GET", `/object/authenticated/${bucket}/${path}`);
      return Buffer.from(await response.arrayBuffer());
    },
    async signedUrl(bucket, path, seconds, downloadAs) {
      const result = await call("POST", `/object/sign/${bucket}/${path}`, { expiresIn: seconds });
      const url = new URL(`/storage/v1${(result as { signedURL: string }).signedURL}`, supabaseUrl);
      if (downloadAs) url.searchParams.set("download", downloadAs);
      return url.href;
    },
    async signedUrls(bucket, paths, seconds) {
      if (paths.length === 0) return new Map();
      const results = (await call("POST", `/object/sign/${bucket}`, {
        expiresIn: seconds,
        paths,
      })) as { path: string; signedURL: string | null }[];
      return new Map(
        results.flatMap(({ path, signedURL }) =>
          signedURL ? [[path, new URL(`/storage/v1${signedURL}`, supabaseUrl).href]] : [],
        ),
      );
    },
    async remove(bucket, paths) {
      if (paths.length > 0) await call("DELETE", `/object/${bucket}`, { prefixes: paths });
    },
    async ensureBuckets() {
      const existing = (await call("GET", "/bucket")) as { id: string }[];
      for (const [id, { maxBytes, mimeTypes }] of Object.entries(BUCKETS)) {
        const settings = {
          public: false,
          file_size_limit: maxBytes,
          allowed_mime_types: mimeTypes,
        };
        if (existing.some((bucket) => bucket.id === id)) {
          await call("PUT", `/bucket/${id}`, settings);
        } else {
          await call("POST", "/bucket", { id, name: id, ...settings });
        }
      }
    },
  };
}
