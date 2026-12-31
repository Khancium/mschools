import { type CryptoKey, createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from "jose";
import { beforeAll, expect, it } from "vitest";
import { createTokenVerifier, type VerifyToken } from "./token-verifier.js";

const url = "https://project.supabase.co";
const userId = "00000000-0000-4000-8000-000000000001";
let verify: VerifyToken;
let key: CryptoKey;
let foreignKey: CryptoKey;

beforeAll(async () => {
  const pair = await generateKeyPair("ES256");
  key = pair.privateKey;
  foreignKey = (await generateKeyPair("ES256")).privateKey;
  const jwk = { ...(await exportJWK(pair.publicKey)), alg: "ES256" };
  verify = createTokenVerifier(url, createLocalJWKSet({ keys: [jwk] }));
});

const token = (claims: Record<string, unknown> = {}, signer = key) =>
  new SignJWT({
    sub: userId,
    iss: `${url}/auth/v1`,
    aud: "authenticated",
    exp: Math.floor(Date.now() / 1000) + 60,
    ...claims,
  })
    .setProtectedHeader({ alg: "ES256" })
    .sign(signer);

const rejected = { statusCode: 401, code: "UNAUTHENTICATED" };

it("returns the identity in a valid token", async () => {
  await expect(verify(await token({ email: "a@example.com" }))).resolves.toEqual({
    userId,
    email: "a@example.com",
  });
  await expect(verify(await token())).resolves.toEqual({ userId, email: null });
});

it.each([
  ["expired", { exp: 1 }],
  ["without expiry", { exp: undefined }],
  ["from another issuer", { iss: "https://evil.example/auth/v1" }],
  ["for another audience", { aud: "anon" }],
  ["without a user", { sub: undefined }],
  ["with a malformed user ID", { sub: "1 or 1=1" }],
])("rejects a token %s", async (_name, claims) => {
  await expect(verify(await token(claims))).rejects.toMatchObject(rejected);
});

it("rejects a token signed with another key", async () => {
  await expect(verify(await token({}, foreignKey))).rejects.toMatchObject(rejected);
});

it("rejects unsigned, shared-secret and malformed tokens", async () => {
  const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const payload = encode({ sub: userId, iss: `${url}/auth/v1`, aud: "authenticated", exp: 9e9 });
  const shared = await new SignJWT({ sub: userId })
    .setProtectedHeader({ alg: "HS256" })
    .sign(new TextEncoder().encode("a".repeat(32)));
  for (const bad of [`${encode({ alg: "none" })}.${payload}.`, shared, "nonsense"]) {
    await expect(verify(bad)).rejects.toMatchObject(rejected);
  }
});

it("reports an unavailable key server separately from a bad token", async () => {
  const offline = createTokenVerifier(url, async () => {
    throw new TypeError("fetch failed");
  });
  await expect(offline(await token())).rejects.toMatchObject({ statusCode: 503 });
});
