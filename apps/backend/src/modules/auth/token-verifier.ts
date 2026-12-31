import { createRemoteJWKSet, errors, jwtVerify, type JWTVerifyGetKey } from "jose";
import { z } from "zod";
import { AppError, unauthenticated } from "../../utils/errors.js";

export interface Identity {
  userId: string;
  email: string | null;
}

/** Returns the identity in a valid access token, and throws otherwise. */
export type VerifyToken = (token: string) => Promise<Identity>;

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
      if (userId.success) {
        const email = z.email().safeParse(payload.email);
        return { userId: userId.data, email: email.success ? email.data : null };
      }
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
