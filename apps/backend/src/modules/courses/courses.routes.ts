import type { Database } from "@mschools/database";
import { courseListQuerySchema } from "@mschools/validation";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import type { FileStorage } from "../../services/file-storage.js";
import { linkPictures } from "../../services/picture-links.js";
import { notFound } from "../../utils/errors.js";
import { findPublicCourse, listCourseCategories, listCourses } from "./courses.repository.js";
import { courseCardSchema, pageOf, publicCourseSchema } from "./courses.schemas.js";

interface Options {
  db: Database;
  storage: FileStorage;
}

/** The public catalog. */
export const courseRoutes: FastifyPluginAsyncZod<Options> = async (app, { db, storage }) => {
  const tags = ["courses"];

  app.get(
    "/course-categories",
    {
      schema: {
        tags,
        summary: "Categories of courses",
        response: {
          200: z.object({ data: z.array(z.object({ id: z.uuid(), name: z.string() })) }),
        },
      },
    },
    async () => ({ data: await listCourseCategories(db) }),
  );

  app.get(
    "/courses",
    {
      schema: {
        tags,
        summary: "Published courses, newest first",
        querystring: courseListQuerySchema,
        response: { 200: pageOf(courseCardSchema) },
      },
    },
    async ({ query }) => {
      const { courses, total } = await listCourses(db, query);
      const paths = courses.map(({ coverPath }) => coverPath);
      const link = await linkPictures(storage, app.log, "course-files", paths);
      return {
        data: courses.map(({ coverPath, ...course }) => ({ ...course, coverUrl: link(coverPath) })),
        meta: { page: query.page, pageSize: query.pageSize, total },
      };
    },
  );

  app.get(
    "/courses/:slug",
    {
      schema: {
        tags,
        summary: "A published course with its outline",
        params: z.object({ slug: z.string().max(200) }),
        response: { 200: z.object({ data: publicCourseSchema }) },
      },
    },
    async ({ params }) => {
      const found = await findPublicCourse(db, params.slug);
      if (!found) throw notFound("Course not found");
      const { coverPath, ...course } = found;
      const link = await linkPictures(storage, app.log, "course-files", [coverPath]);
      return { data: { ...course, coverUrl: link(coverPath) } };
    },
  );
};
