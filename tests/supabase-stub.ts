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

interface StoredFile {
  content: Buffer;
  type: string;
}
interface Reply {
  status: number;
  body?: object;
  file?: StoredFile & { downloadAs: string | null };
}

const readBody = async (request: IncomingMessage) => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
};

/**
 * Stands in for the parts of Supabase that the platform uses: sign-in and file storage.
 * Tokens are really signed, so the backend verifies them as in production. Emails count
 * as confirmed. File links carry a random token, like signed links.
 */
export async function startSupabaseStub(identities: Omit<Identity, "metadata">[]) {
  const { privateKey, publicKey } = await generateKeyPair("ES256");
  const jwk = { ...(await exportJWK(publicKey)), alg: "ES256", kid: "e2e" };
  const byId = new Map(identities.map((item) => [item.id, { ...item, metadata: {} } as Identity]));
  const tokens = new Map<string, string>();
  const files = new Map<string, StoredFile>();
  const links = new Map<string, string>();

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

  function handleStorage(request: IncomingMessage, url: URL, content: Buffer): Reply {
    const path = url.pathname.replace("/storage/v1/object/", "");
    if (request.method === "GET" && path.startsWith("authenticated/")) {
      const file = files.get(path.replace("authenticated/", ""));
      return file
        ? { status: 200, file: { ...file, downloadAs: null } }
        : { status: 400, body: { message: "Object not found" } };
    }
    if (request.method === "GET") {
      const key = path.replace("sign/", "");
      const file = files.get(key);
      return file && links.get(url.searchParams.get("token") ?? "") === key
        ? { status: 200, file: { ...file, downloadAs: url.searchParams.get("download") } }
        : { status: 400, body: { message: "Invalid link" } };
    }
    if (request.method === "DELETE") {
      const { prefixes } = JSON.parse(content.toString()) as { prefixes: string[] };
      for (const prefix of prefixes) files.delete(`${path}/${prefix}`);
      return { status: 200, body: [] };
    }
    if (path.startsWith("sign/")) {
      const link = (key: string) => {
        const token = randomUUID();
        links.set(token, key);
        return `/object/sign/${key}?token=${token}`;
      };
      const key = path.replace("sign/", "");
      const { paths } = JSON.parse(content.toString()) as { paths?: string[] };
      return {
        status: 200,
        body: paths
          ? paths.map((item) => ({ path: item, signedURL: link(`${key}/${item}`) }))
          : { signedURL: link(key) },
      };
    }
    files.set(path, { content, type: request.headers["content-type"] ?? "" });
    return { status: 200, body: {} };
  }

  async function handle(request: IncomingMessage): Promise<Reply> {
    const url = new URL(request.url ?? "/", AUTH_URL);
    const content = await readBody(request);
    if (url.pathname.startsWith("/storage/v1/")) return handleStorage(request, url, content);
    const [status, body] = await handleAuth(request, url, content);
    return { status, ...(body && { body }) };
  }

  async function handleAuth(
    request: IncomingMessage,
    { pathname }: URL,
    content: Buffer,
  ): Promise<[status: number, body?: object]> {
    const route = `${request.method} ${pathname.replace("/auth/v1", "")}`;
    const body = content.length > 0 ? JSON.parse(content.toString()) : {};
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
      ({ status, body, file }) => {
        if (!file) return void response.writeHead(status).end(body && JSON.stringify(body));
        response.setHeader("content-type", file.type);
        if (file.downloadAs) {
          response.setHeader("content-disposition", `attachment; filename="${file.downloadAs}"`);
        }
        response.end(file.content);
      },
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
