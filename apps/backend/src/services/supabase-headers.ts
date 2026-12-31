/** Authenticates backend calls to Supabase with the secret key. */
export function supabaseHeaders(secretKey: string): Record<string, string> {
  // Legacy keys are JWTs and must also be sent as a bearer token.
  return secretKey.startsWith("eyJ")
    ? { apikey: secretKey, authorization: `Bearer ${secretKey}` }
    : { apikey: secretKey };
}
