import { randomUUID } from "node:crypto";
import { createServer, type IncomingMessage } from "node:http";
import { exportJWK, generateKeyPair, SignJWT } from "jose";
import { AUTH_PORT, AUTH_URL } from "./ports.ts";

interface Identity {
  id: string;
  email: string;
  password: string;
  metadata: Record<string, unknown>;
}

const readJson = async (request: IncomingMessage) => {
  let text = "";
  for await (const chunk of request) text += chunk;
  return text ? JSON.parse(text) : {};
};

/**
 * Stands in for the parts of Supabase Auth that the web app uses. Tokens are really
 * signed, so the backend verifies them as in production. Emails count as confirmed.
 */
export async function startAuthStub(identities: Omit<Identity, "metadata">[]) {
  const { privateKey, publicKey } = await generateKeyPair("ES256");
  const jwk = { ...(await exportJWK(publicKey)), alg: "ES256", kid: "e2e" };
  const byId = new Map(identities.map((item) => [item.id, { ...item, metadata: {} } as Identity]));
  const tokens = new Map<string, string>();

  const publicUser = ({ id, email, metadata }: Identity) => ({
    id,
    aud: "authenticated",
    role: "authenticated",
    email,
    app_metadata: {},
    user_metadata: metadata,
    created_at: new Date().toISOString(),
  });

  const createSession = async (identity: Identity) => {
    const token = await new SignJWT({ email: identity.email })
      .setProtectedHeader({ alg: "ES256", kid: "e2e" })
      .setSubject(identity.id)
      .setIssuer(`${AUTH_URL}/auth/v1`)
      .setAudience("authenticated")
      .setIssuedAt()
      .setExpirationTime("1h")
      .sign(privateKey);
    tokens.set(token, identity.id);
    return {
      access_token: token,
      token_type: "bearer",
      expires_in: 3600,
      expires_at: Math.floor(Date.now() / 1000) + 3600,
      refresh_token: randomUUID(),
      user: publicUser(identity),
    };
  };

  async function handle(request: IncomingMessage): Promise<[status: number, body?: object]> {
    const { pathname } = new URL(request.url ?? "/", AUTH_URL);
    const route = `${request.method} ${pathname.replace("/auth/v1", "")}`;
    const body = await readJson(request);
    const caller = byId.get(
      tokens.get(request.headers.authorization?.replace("Bearer ", "") ?? "") ?? "",
    );

    if (route === "GET /.well-known/jwks.json") return [200, { keys: [jwk] }];
    if (route === "POST /signup") {
      const identity = {
        id: randomUUID(),
        email: body.email,
        password: body.password,
        metadata: body.data ?? {},
      };
      byId.set(identity.id, identity);
      return [200, await createSession(identity)];
    }
    if (route === "POST /token") {
      const match = [...byId.values()].find(
        ({ email, password }) => email === body.email && password === body.password,
      );
      return match
        ? [200, await createSession(match)]
        : [400, { code: "invalid_credentials", message: "Invalid login credentials" }];
    }
    if (route === "GET /user" && caller) return [200, publicUser(caller)];
    if (route === "PUT /user" && caller) {
      if (body.password) caller.password = body.password;
      return [200, publicUser(caller)];
    }
    if (route === "POST /logout") return [204];
    if (route.startsWith("DELETE /admin/users/")) {
      byId.delete(pathname.split("/").at(-1)!);
      return [200, {}];
    }
    return [404, { message: "Not found" }];
  }

  const server = createServer((request, response) => {
    response.setHeader("access-control-allow-origin", "*");
    response.setHeader("access-control-allow-headers", "*, authorization");
    response.setHeader("access-control-allow-methods", "*");
    response.setHeader("content-type", "application/json");
    if (request.method === "OPTIONS") return void response.writeHead(204).end();
    handle(request).then(
      ([status, body]) => response.writeHead(status).end(body && JSON.stringify(body)),
      (error: unknown) => response.writeHead(500).end(JSON.stringify({ message: String(error) })),
    );
  });
  await new Promise<void>((resolve, reject) => {
    server.once("error", reject).listen(AUTH_PORT, resolve);
  });
  return () => {
    server.closeAllConnections();
    server.close();
  };
}
