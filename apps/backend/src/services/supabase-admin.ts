import { supabaseHeaders } from "./supabase-headers.js";

/** Deletes the sign-in identity of a user. Succeeds if it is already gone. */
export type DeleteIdentity = (userId: string) => Promise<void>;

export function createIdentityDeleter(supabaseUrl: string, secretKey: string): DeleteIdentity {
  return async (userId) => {
    const response = await fetch(
      new URL(`/auth/v1/admin/users/${encodeURIComponent(userId)}`, supabaseUrl),
      {
        method: "DELETE",
        headers: supabaseHeaders(secretKey),
        signal: AbortSignal.timeout(10_000),
      },
    );
    if (!response.ok && response.status !== 404) {
      throw new Error(`Supabase could not delete the identity (${response.status})`);
    }
  };
}
