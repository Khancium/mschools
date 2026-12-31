import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";
import { z } from "zod";
import { AppError, unauthenticated } from "../../utils/errors.js";

/** Returns the user ID from a valid access token, and throws otherwise. */
export type VerifyToken = (token: string) => Promise<string>;

const INVALID_TOKEN_CODES = new Set([
  errors.JWTExpired.code,
  errors.JWTClaimValidationFailed.code,
  errors.JWTInvalid.code,
  errors.JWSInvalid.code,
  errors.JWSSignatureVerificationFailed.code,
  errors.JOSEAlgNotAllowed.code,
  errors.JOSENotSupported.code,
  errors.JWKSNoMatchingKey.code,
]);

/** Supabase signs with a private key, so the backend needs only the public keys. */
export function createTokenVerifier(
  supabaseUrl: string,
  keys: JWTVerifyGetKey = createRemoteJWKSet(
    new URL("/auth/v1/.well-known/jwks.json", supabaseUrl),
  ),
): VerifyToken {
  const issuer = `${supabaseUrl}/auth/v1`;

  return async (token) => {
    try {
      const { payload } = await jwtVerify(token, keys, {
        issuer,
        audience: "authenticated",
        algorithms: ["ES256", "RS256"],
        requiredClaims: ["sub", "exp"],
      });
      const userId = z.uuid().safeParse(payload.sub);
      if (userId.success) return userId.data;
    } catch (error) {
      if (!(error instanceof errors.JOSEError && INVALID_TOKEN_CODES.has(error.code))) {
        throw Object.assign(
          new AppError(503, "AUTH_UNAVAILABLE", "Sign-in is temporarily unavailable"),
          { cause: error },
        );
      }
    }
    throw unauthenticated("Your session is invalid or has expired");
  };
}
