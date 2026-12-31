import { type Database, userProfiles } from "@mschools/database";
import type { Profile } from "@mschools/types";
import { updateProfileSchema } from "@mschools/validation";
import { eq } from "drizzle-orm";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { currentAccount } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import { notFound } from "../../utils/errors.js";
import { assertLanguage } from "../reference/reference.repository.js";

const profileResponse = z.object({
  data: z.object({
    fullName: z.string(),
    countryCode: z.string().nullable(),
    city: z.string().nullable(),
    phone: z.string().nullable(),
    preferredLanguage: z.string(),
    timeZone: z.string(),
  }) satisfies z.ZodType<Profile>,
});

const columns = {
  fullName: userProfiles.fullName,
  countryCode: userProfiles.countryCode,
  city: userProfiles.city,
  phone: userProfiles.phone,
  preferredLanguage: userProfiles.preferredLanguage,
  timeZone: userProfiles.timeZone,
};

export const profileRoutes: FastifyPluginAsyncZod<{ db: Database }> = async (app, { db }) => {
  const onRequest = [app.authenticate, requirePermission("profile.manage")];
  const shared = {
    tags: ["profiles"],
    security: [{ bearerAuth: [] }],
    response: { 200: profileResponse },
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
      return { data: profile };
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
      const [profile] = await db
        .update(userProfiles)
        .set(request.body)
        .where(eq(userProfiles.userId, currentAccount(request).id))
        .returning(columns);
      if (!profile) throw notFound();
      return { data: profile };
    },
  );
};
