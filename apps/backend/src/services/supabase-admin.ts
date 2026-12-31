/** Deletes the sign-in identity of a user. Succeeds if it is already gone. */
export type DeleteIdentity = (userId: string) => Promise<void>;

export function createIdentityDeleter(supabaseUrl: string, secretKey: string): DeleteIdentity {
  const headers: Record<string, string> = { apikey: secretKey };
  // Legacy keys are JWTs and must also be sent as a bearer token.
  if (secretKey.startsWith("eyJ")) headers.authorization = `Bearer ${secretKey}`;

  return async (userId) => {
    const response = await fetch(
      new URL(`/auth/v1/admin/users/${encodeURIComponent(userId)}`, supabaseUrl),
      { method: "DELETE", headers, signal: AbortSignal.timeout(10_000) },
    );
    if (!response.ok && response.status !== 404) {
      throw new Error(`Supabase could not delete the identity (${response.status})`);
    }
  };
}
