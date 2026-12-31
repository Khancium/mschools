"use client";

import {
  COURSE_FILE_MIME_TYPES,
  FILE_RESOURCE_TYPES,
  type FileResourceType,
  MAX_COURSE_FILE_BYTES,
  RESOURCE_TYPES,
  type ResourceType,
} from "@mschools/constants";
import type { ManagedLesson } from "@mschools/types";
import { resourceFileQuerySchema, resourceLinkSchema } from "@mschools/validation";
import { useState } from "react";
import { FileButton } from "@/components/file-button";
import { Button } from "@/components/ui/button";
import { InputField, SelectField } from "@/components/ui/field";
import { Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { resourceTypeLabel } from "@/lib/labels";
import { problemsOf } from "@/lib/problems";
import { useCourseChange } from "./use-course-change";

const isFileType = (type: ResourceType): type is FileResourceType =>
  (FILE_RESOURCE_TYPES as readonly ResourceType[]).includes(type);

const fileHint: Record<FileResourceType, string> = {
  IMAGE: "JPEG, PNG or WebP",
  DOCUMENT: "PDF",
  WORKSHEET: "PDF",
  AUDIO: "MP3 or WAV",
};
const empty = { title: "", url: "" };

export function Materials({ courseId, lesson }: { courseId: string; lesson: ManagedLesson }) {
  const [type, setType] = useState<ResourceType>("DOCUMENT");
  const [draft, setDraft] = useState(empty);
  const [checked, setChecked] = useState(false);
  const [sizeError, setSizeError] = useState<string>();

  const reset = () => {
    setDraft(empty);
    setChecked(false);
  };
  const add = useCourseChange(courseId, (file: File | null) => {
    if (isFileType(type) && file) {
      return api.managedCourses.addFile(lesson.id, { type, title: draft.title.trim() }, file);
    }
    return api.managedCourses.addLink(
      lesson.id,
      resourceLinkSchema.parse({ type, title: draft.title, url: draft.url }),
    );
  });
  const remove = useCourseChange(courseId, api.managedCourses.removeResource);
  const result = isFileType(type)
    ? resourceFileQuerySchema.safeParse({ type, title: draft.title })
    : resourceLinkSchema.safeParse({ type, title: draft.title, url: draft.url });
  const problems = checked ? problemsOf(result.error) : {};
  const error = add.error ?? remove.error;

  const submit = (file: File | null) => {
    setChecked(true);
    const isTooLarge = file !== null && file.size > MAX_COURSE_FILE_BYTES;
    setSizeError(isTooLarge ? "The file is larger than 20 MB" : undefined);
    if (result.success && !isTooLarge) add.mutate(file, { onSuccess: reset });
  };

  return (
    <fieldset className="grid gap-4 border-t pt-4">
      <legend className="float-left font-medium">Materials</legend>
      {lesson.resources.length > 0 && (
        <ul className="divide-y rounded-md border">
          {lesson.resources.map((resource) => (
            <li key={resource.id} className="flex items-center gap-3 px-3 py-1">
              <span className="min-w-0 flex-1 break-words">
                {resourceTypeLabel[resource.type]}: {resource.title}
              </span>
              <Button
                variant="ghost"
                aria-label={`Remove ${resource.title}`}
                disabled={remove.isPending}
                onClick={() => remove.mutate(resource.id)}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Type of material"
          value={type}
          onChange={(event) => setType(event.target.value as ResourceType)}
        >
          {RESOURCE_TYPES.map((value) => (
            <option key={value} value={value}>
              {resourceTypeLabel[value]}
            </option>
          ))}
        </SelectField>
        <InputField
          label="Title of the material"
          maxLength={150}
          value={draft.title}
          error={problems.title}
          onChange={(event) => setDraft({ ...draft, title: event.target.value })}
        />
      </div>
      {!isFileType(type) && (
        <InputField
          label="Web address"
          type="url"
          placeholder="https://"
          value={draft.url}
          error={problems.url}
          onChange={(event) => setDraft({ ...draft, url: event.target.value })}
        />
      )}
      {(sizeError || error) && <Message tone="error">{sizeError ?? errorMessage(error)}</Message>}
      <div className="flex flex-wrap items-center gap-3">
        {isFileType(type) ? (
          <>
            <FileButton
              label={add.isPending ? "Uploading…" : "Choose a file"}
              accept={COURSE_FILE_MIME_TYPES[type].join(",")}
              disabled={add.isPending}
              onFile={submit}
            />
            <span className="text-muted-foreground">{fileHint[type]}, up to 20 MB</span>
          </>
        ) : (
          <Button variant="outline" disabled={add.isPending} onClick={() => submit(null)}>
            Add link
          </Button>
        )}
      </div>
    </fieldset>
  );
}
