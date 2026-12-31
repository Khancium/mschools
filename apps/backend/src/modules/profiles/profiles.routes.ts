import { AVATAR_MIME_TYPES, MAX_AVATAR_BYTES } from "@mschools/constants";
import { type Database, userProfiles } from "@mschools/database";
import type { Profile } from "@mschools/types";
import { type UpdateProfileInput, updateProfileSchema } from "@mschools/validation";
import { eq } from "drizzle-orm";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { currentAccount } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { acceptFiles } from "../../middleware/file-uploads.js";
import type { FileStorage } from "../../services/file-storage.js";
import { notFound } from "../../utils/errors.js";
import { checkFile } from "../../utils/files.js";
import { assertLanguage } from "../reference/reference.repository.js";

const profileResponse = z.object({
  data: z.object({
    fullName: z.string(),
    countryCode: z.string().nullable(),
    city: z.string().nullable(),
    phone: z.string().nullable(),
    preferredLanguage: z.string(),
    timeZone: z.string(),
    avatarUrl: z.string().nullable(),
  }) satisfies z.ZodType<Profile>,
});

const columns = {
  fullName: userProfiles.fullName,
  countryCode: userProfiles.countryCode,
  city: userProfiles.city,
  phone: userProfiles.phone,
  preferredLanguage: userProfiles.preferredLanguage,
  timeZone: userProfiles.timeZone,
  avatarPath: userProfiles.avatarPath,
};

interface Options {
  db: Database;
  storage: FileStorage;
}

export const profileRoutes: FastifyPluginAsyncZod<Options> = async (app, { db, storage }) => {
  acceptFiles(app);
  const onRequest = [app.authenticate, requirePermission("profile.manage")];
  const shared = {
    tags: ["profiles"],
    security: [{ bearerAuth: [] }],
    response: { 200: profileResponse },
  };

  type Row = Omit<Profile, "avatarUrl"> & { avatarPath: string | null };
  const present = async ({ avatarPath, ...profile }: Row): Promise<{ data: Profile }> => ({
    data: {
      ...profile,
      avatarUrl: avatarPath && (await storage.signedUrl("avatars", avatarPath, 3600)),
    },
  });

  const update = async (userId: string, changes: UpdateProfileInput) => {
    const [profile] = await db
      .update(userProfiles)
      .set(changes)
      .where(eq(userProfiles.userId, userId))
      .returning(columns);
    if (!profile) throw notFound();
    return present(profile);
  };

  /** Replaces the picture and deletes the previous file. */
  const replaceAvatar = async (userId: string, avatarPath: string | null) => {
    const row = await db.transaction(async (tx) => {
      const [previous] = await tx
        .select({ avatarPath: userProfiles.avatarPath })
        .from(userProfiles)
        .where(eq(userProfiles.userId, userId))
        .for("update");
      const [saved] = await tx
        .update(userProfiles)
        .set({ avatarPath })
        .where(eq(userProfiles.userId, userId))
        .returning(columns);
      if (!saved) throw notFound();
      if (previous?.avatarPath) await storage.remove("avatars", [previous.avatarPath]);
      return saved;
    });
    return present(row);
  };

  app.get(
    "/profiles/me",
    { onRequest, schema: { ...shared, summary: "The signed-in user's profile" } },
    async (request) => {
      const [profile] = await db
        .select(columns)
        .from(userProfiles)
        .where(eq(userProfiles.userId, currentAccount(request).id));
      if (!profile) throw notFound();
      return present(profile);
    },
  );

  app.patch(
    "/profiles/me",
    {
      onRequest,
      schema: { ...shared, summary: "Change profile fields", body: updateProfileSchema },
    },
    async (request) => {
      const { preferredLanguage } = request.body;
      if (preferredLanguage) await assertLanguage(db, preferredLanguage);
      return update(currentAccount(request).id, request.body);
    },
  );

  app.put(
    "/profiles/me/avatar",
    {
      onRequest,
      bodyLimit: MAX_AVATAR_BYTES,
      schema: {
        ...shared,
        summary: "Set the profile picture. The body is the JPEG, PNG or WebP file itself",
      },
    },
    async (request) => {
      const userId = currentAccount(request).id;
      const file = checkFile(request.body, request.headers["content-type"], AVATAR_MIME_TYPES);
      const path = `${userId}/${file.name}`;
      await storage.upload("avatars", path, file.content, file.mimeType);
      try {
        return await replaceAvatar(userId, path);
      } catch (error) {
        await storage.remove("avatars", [path]);
        throw error;
      }
    },
  );

  app.delete(
    "/profiles/me/avatar",
    { onRequest, schema: { ...shared, summary: "Remove the profile picture" } },
    async (request) => replaceAvatar(currentAccount(request).id, null),
  );
};
