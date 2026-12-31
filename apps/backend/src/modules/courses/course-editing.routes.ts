import { MAX_AVATAR_BYTES, MAX_COURSE_FILE_BYTES } from "@mschools/constants";
import type { Database } from "@mschools/database";
import type { ManagedCourse } from "@mschools/types";
import {
  adminCourseListQuerySchema,
  courseLessonSchema,
  courseModerationSchema,
  courseModuleSchema,
  courseSchema,
  courseStatusSchema,
  enrollmentAccessSchema,
  paginationQuerySchema,
  positionSchema,
  resourceFileQuerySchema,
  resourceLinkSchema,
  uuidSchema,
} from "@mschools/validation";
import type { FastifyPluginAsyncZod } from "fastify-type-provider-zod";
import { z } from "zod";
import { currentAccount } from "../../middleware/authenticate.js";
import { assertOwnerOrAdmin, requirePermission, requireRole } from "../../middleware/authorize.js";
import { acceptFiles } from "../../middleware/file-uploads.js";
import type { FileStorage } from "../../services/file-storage.js";
import { linkPictures } from "../../services/picture-links.js";
import {
  addFile,
  addLesson,
  addLink,
  addModule,
  createCourse,
  getManagedCourse,
  moderateCourse,
  moveLesson,
  moveModule,
  removeLesson,
  removeModule,
  removeResource,
  renameModule,
  replaceCover,
  saveCourse,
  saveLesson,
  setCourseStatus,
  setCover,
} from "./course-editing.service.js";
import { listAllCourses, listTutorCourses, type WithCover } from "./courses.repository.js";
import {
  courseStudentSchema,
  courseSummarySchema,
  managedCourseSchema,
  pageOf,
} from "./courses.schemas.js";
import { listStudents, setEnrollmentAccess } from "./learning.service.js";

interface Options {
  db: Database;
  storage: FileStorage;
}

/** For the tutor of a course and administrators. Every change returns the whole course. */
export const courseEditingRoutes: FastifyPluginAsyncZod<Options> = async (app, { db, storage }) => {
  acceptFiles(app);
  const onRequest = [app.authenticate, requirePermission("course.manage")];
  const tagged = { tags: ["course editing"], security: [{ bearerAuth: [] }] };
  const shared = { ...tagged, params: z.object({ id: uuidSchema }) };
  const response = { 200: z.object({ data: managedCourseSchema }) };

  const present = async (change: Promise<WithCover<ManagedCourse>>) => {
    const { coverPath, ...course } = await change;
    const link = await linkPictures(storage, app.log, "course-files", [coverPath]);
    return { data: { ...course, coverUrl: link(coverPath) } };
  };

  app.get(
    "/tutor-profiles/:id/courses",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "A tutor's courses in every status",
        response: { 200: z.object({ data: z.array(courseSummarySchema) }) },
      },
    },
    async (request) => {
      assertOwnerOrAdmin(currentAccount(request), request.params.id);
      return { data: await listTutorCourses(db, request.params.id) };
    },
  );

  app.post(
    "/tutor-profiles/:id/courses",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Start a draft course",
        body: courseSchema,
        response: { 201: response[200] },
      },
    },
    async (request, reply) =>
      reply
        .status(201)
        .send(await present(createCourse(db, request, request.params.id, request.body))),
  );

  app.get(
    "/managed-courses/:id",
    { onRequest, schema: { ...shared, summary: "A course for editing", response } },
    (request) => present(getManagedCourse(db, request, request.params.id)),
  );

  app.put(
    "/managed-courses/:id",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Replace the details of a course",
        body: courseSchema,
        response,
      },
    },
    (request) => present(saveCourse(db, request, request.params.id, request.body)),
  );

  app.put(
    "/managed-courses/:id/status",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Publish or archive a course",
        body: courseStatusSchema,
        response,
      },
    },
    (request) => present(setCourseStatus(db, request, request.params.id, request.body.status)),
  );

  app.put(
    "/managed-courses/:id/cover",
    {
      onRequest,
      bodyLimit: MAX_AVATAR_BYTES,
      schema: {
        ...shared,
        summary: "Set the cover. The body is the JPEG, PNG or WebP file itself",
        response,
      },
    },
    (request) => present(setCover(db, storage, request, request.params.id)),
  );

  app.delete(
    "/managed-courses/:id/cover",
    { onRequest, schema: { ...shared, summary: "Remove the cover", response } },
    (request) => present(replaceCover(db, storage, request, request.params.id, null)),
  );

  app.post(
    "/managed-courses/:id/modules",
    {
      onRequest,
      schema: { ...shared, summary: "Add a module", body: courseModuleSchema, response },
    },
    (request) => present(addModule(db, request, request.params.id, request.body.title)),
  );

  app.put(
    "/course-modules/:id",
    {
      onRequest,
      schema: { ...shared, summary: "Rename a module", body: courseModuleSchema, response },
    },
    (request) => present(renameModule(db, request, request.params.id, request.body.title)),
  );

  app.put(
    "/course-modules/:id/position",
    {
      onRequest,
      schema: { ...shared, summary: "Move a module", body: positionSchema, response },
    },
    (request) => present(moveModule(db, request, request.params.id, request.body.position)),
  );

  app.delete(
    "/course-modules/:id",
    { onRequest, schema: { ...shared, summary: "Archive a module with its lessons", response } },
    (request) => present(removeModule(db, request, request.params.id)),
  );

  app.post(
    "/course-modules/:id/lessons",
    {
      onRequest,
      schema: { ...shared, summary: "Add a lesson", body: courseLessonSchema, response },
    },
    (request) => present(addLesson(db, request, request.params.id, request.body)),
  );

  app.put(
    "/course-lessons/:id",
    {
      onRequest,
      schema: { ...shared, summary: "Replace a lesson", body: courseLessonSchema, response },
    },
    (request) => present(saveLesson(db, request, request.params.id, request.body)),
  );

  app.put(
    "/course-lessons/:id/position",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Move a lesson within its module",
        body: positionSchema,
        response,
      },
    },
    (request) => present(moveLesson(db, request, request.params.id, request.body.position)),
  );

  app.delete(
    "/course-lessons/:id",
    { onRequest, schema: { ...shared, summary: "Archive a lesson", response } },
    (request) => present(removeLesson(db, request, request.params.id)),
  );

  app.post(
    "/course-lessons/:id/links",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Add a video link or another web address",
        body: resourceLinkSchema,
        response,
      },
    },
    (request) => present(addLink(db, request, request.params.id, request.body)),
  );

  app.post(
    "/course-lessons/:id/files",
    {
      onRequest,
      bodyLimit: MAX_COURSE_FILE_BYTES,
      schema: {
        ...shared,
        summary: "Add a file. The body is the file itself",
        querystring: resourceFileQuerySchema,
        response,
      },
    },
    (request) => present(addFile(db, storage, request, request.params.id, request.query)),
  );

  app.delete(
    "/course-resources/:id",
    { onRequest, schema: { ...shared, summary: "Remove a link or file", response } },
    (request) => present(removeResource(db, storage, request, request.params.id)),
  );

  app.get(
    "/managed-courses/:id/enrollments",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Students of a course with their progress",
        querystring: paginationQuerySchema,
        response: { 200: pageOf(courseStudentSchema) },
      },
    },
    async (request) => {
      const { page, pageSize } = request.query;
      const { students, total } = await listStudents(db, request, request.params.id, request.query);
      return { data: students, meta: { page, pageSize, total } };
    },
  );

  app.put(
    "/enrollments/:id/access",
    {
      onRequest,
      schema: {
        ...shared,
        summary: "Remove a student's access, or give it back",
        body: enrollmentAccessSchema,
        response: { 204: z.undefined() },
      },
    },
    async (request, reply) => {
      await setEnrollmentAccess(db, request, request.params.id, request.body.hasAccess);
      return reply.status(204).send();
    },
  );

  const adminOnly = [app.authenticate, requireRole("ADMIN", "SUPER_ADMIN")];

  app.get(
    "/admin/courses",
    {
      onRequest: adminOnly,
      schema: {
        ...tagged,
        summary: "All courses",
        querystring: adminCourseListQuerySchema,
        response: { 200: pageOf(courseSummarySchema) },
      },
    },
    async ({ query }) => {
      const { courses, total } = await listAllCourses(db, query);
      return { data: courses, meta: { page: query.page, pageSize: query.pageSize, total } };
    },
  );

  app.put(
    "/admin/courses/:id/moderation",
    {
      onRequest: adminOnly,
      schema: {
        ...shared,
        summary: "Hide a course with a reason, or show it again",
        body: courseModerationSchema,
        response,
      },
    },
    (request) => present(moderateCourse(db, request, request.params.id, request.body.reason)),
  );
};
