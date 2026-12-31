import type { Database } from "@mschools/database";
import type { EnrollmentDetail } from "@mschools/types";
import { enrollSchema, lessonCompletionSchema, uuidSchema } from "@mschools/validation";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { currentAccount } from "../../middleware/authenticate.js";
import { requirePermission } from "../../middleware/authorize.js";
import type { FileStorage } from "../../services/file-storage.js";
import { linkPictures } from "../../services/picture-links.js";
import type { WithCover } from "./courses.repository.js";
import { enrollmentDetailSchema, enrollmentSchema, lessonSchema } from "./courses.schemas.js";
import {
  createResourceLink,
  enroll,
  getEnrollment,
  getLesson,
  leaveCourse,
  listEnrollments,
  setLessonCompleted,
} from "./learning.service.js";

interface Options {
  db: Database;
  storage: FileStorage;
}

/** For the student. Lessons can also be opened by the tutor and administrators. */
export const learningRoutes: FastifyPluginAsyncZod<Options> = async (app, { db, storage }) => {
  const canEnroll = [app.authenticate, requirePermission("course.enroll")];
  const canBrowse = [app.authenticate, requirePermission("course.browse")];
  const tagged = { tags: ["learning"], security: [{ bearerAuth: [] }] };
  const shared = { ...tagged, params: z.object({ id: uuidSchema }) };
  const response = { 200: z.object({ data: enrollmentDetailSchema }) };

  const present = async (found: Promise<WithCover<EnrollmentDetail>>) => {
    const { coverPath, ...enrollment } = await found;
    const link = await linkPictures(storage, app.log, "course-files", [coverPath]);
    return { data: { ...enrollment, coverUrl: link(coverPath) } };
  };

  app.post(
    "/enrollments",
    {
      onRequest: canEnroll,
      schema: {
        ...tagged,
        summary: "Enrol in a published course",
        body: enrollSchema,
        response,
      },
    },
    (request) => present(enroll(db, currentAccount(request), request.body.courseId)),
  );

  app.get(
    "/enrollments",
    {
      onRequest: canEnroll,
      schema: {
        ...tagged,
        summary: "The caller's courses with progress",
        response: { 200: z.object({ data: z.array(enrollmentSchema) }) },
      },
    },
    async (request) => {
      const found = await listEnrollments(db, currentAccount(request).id);
      const paths = found.map(({ coverPath }) => coverPath);
      const link = await linkPictures(storage, app.log, "course-files", paths);
      return {
        data: found.map(({ coverPath, ...item }) => ({ ...item, coverUrl: link(coverPath) })),
      };
    },
  );

  app.get(
    "/enrollments/:id",
    {
      onRequest: canEnroll,
      schema: { ...shared, summary: "One of the caller's courses with its lessons", response },
    },
    (request) => present(getEnrollment(db, currentAccount(request).id, request.params.id)),
  );

  app.delete(
    "/enrollments/:id",
    {
      onRequest: canEnroll,
      schema: {
        ...shared,
        summary: "Leave a course. Progress is kept",
        response: { 204: z.undefined() },
      },
    },
    async (request, reply) => {
      await leaveCourse(db, currentAccount(request).id, request.params.id);
      return reply.status(204).send();
    },
  );

  app.put(
    "/enrollments/:id/lessons/:lessonId",
    {
      onRequest: canEnroll,
      schema: {
        ...tagged,
        summary: "Mark a lesson as completed or not",
        params: z.object({ id: uuidSchema, lessonId: uuidSchema }),
        body: lessonCompletionSchema,
        response,
      },
    },
    (request) => {
      const { id, lessonId } = request.params;
      const studentId = currentAccount(request).id;
      return present(setLessonCompleted(db, studentId, id, lessonId, request.body.isCompleted));
    },
  );

  app.get(
    "/course-lessons/:id",
    {
      onRequest: canBrowse,
      schema: {
        ...shared,
        summary: "The content of a lesson, for people with access",
        response: { 200: z.object({ data: lessonSchema }) },
      },
    },
    async (request) => ({
      data: await getLesson(db, currentAccount(request), request.params.id),
    }),
  );

  app.post(
    "/course-resources/:id/link",
    {
      onRequest: canBrowse,
      schema: {
        ...shared,
        summary: "Create a temporary link to a file of a lesson",
        response: {
          200: z.object({ data: z.object({ url: z.url(), expiresInSeconds: z.number() }) }),
        },
      },
    },
    async (request) => ({
      data: await createResourceLink(db, storage, currentAccount(request), request.params.id),
    }),
  );
};
