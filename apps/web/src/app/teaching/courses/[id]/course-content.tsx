"use client";

import type { ManagedCourse, ManagedLesson, ManagedModule } from "@mschools/types";
import {
  type CourseLessonInput,
  courseLessonSchema,
  courseModuleSchema,
} from "@mschools/validation";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputField, TextAreaField } from "@/components/ui/field";
import { Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { problemsOf } from "@/lib/problems";
import { Materials } from "./materials";
import { useCourseChange } from "./use-course-change";

export function CourseContent({ course }: { course: ManagedCourse }) {
  return (
    <>
      <h2 className="text-xl font-semibold">Modules and lessons</h2>
      {course.modules.map((module, index) => (
        <ModuleCard
          key={module.id}
          courseId={course.id}
          module={module}
          position={index + 1}
          count={course.modules.length}
        />
      ))}
      <Card title="Add a module" description="A module is a chapter that contains lessons.">
        <TitleForm
          label="Module title"
          submitLabel="Add module"
          courseId={course.id}
          save={(title) => api.managedCourses.addModule(course.id, title)}
        />
      </Card>
    </>
  );
}

interface TitleFormProps {
  label: string;
  submitLabel: string;
  courseId: string;
  value?: string;
  save: (title: string) => Promise<ManagedCourse>;
  onSaved?: () => void;
}

function TitleForm({ label, submitLabel, courseId, value = "", save, onSaved }: TitleFormProps) {
  const [title, setTitle] = useState(value);
  const [checked, setChecked] = useState(false);
  const change = useCourseChange(courseId, save);
  const result = courseModuleSchema.safeParse({ title });
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setChecked(true);
    if (!result.success) return;
    change.mutate(result.data.title, {
      onSuccess: () => {
        setTitle(value);
        setChecked(false);
        onSaved?.();
      },
    });
  };
  return (
    <form onSubmit={submit} className="grid items-start gap-3">
      <InputField
        label={label}
        maxLength={150}
        value={title}
        error={checked ? problemsOf(result.error).title : undefined}
        onChange={(event) => setTitle(event.target.value)}
      />
      {change.error && <Message tone="error">{errorMessage(change.error)}</Message>}
      <Button type="submit" className="justify-self-start" disabled={change.isPending}>
        {submitLabel}
      </Button>
    </form>
  );
}

interface OrderButtonsProps {
  title: string;
  position: number;
  count: number;
  disabled: boolean;
  onMove: (position: number) => void;
}

function OrderButtons({ title, position, count, disabled, onMove }: OrderButtonsProps) {
  return (
    <>
      <Button
        variant="ghost"
        aria-label={`Move ${title} up`}
        disabled={disabled || position === 1}
        onClick={() => onMove(position - 1)}
      >
        ↑
      </Button>
      <Button
        variant="ghost"
        aria-label={`Move ${title} down`}
        disabled={disabled || position === count}
        onClick={() => onMove(position + 1)}
      >
        ↓
      </Button>
    </>
  );
}

interface ModuleCardProps {
  courseId: string;
  module: ManagedModule;
  position: number;
  count: number;
}

function ModuleCard({ courseId, module, position, count }: ModuleCardProps) {
  const { id, title, lessons } = module;
  const [isRenaming, setIsRenaming] = useState(false);
  const [isAdding, setIsAdding] = useState(false);
  const change = useCourseChange(courseId, (run: () => Promise<ManagedCourse>) => run());
  return (
    <Card title={title}>
      <div className="flex flex-wrap items-center gap-1">
        <OrderButtons
          title={title}
          position={position}
          count={count}
          disabled={change.isPending}
          onMove={(to) => change.mutate(() => api.managedCourses.moveModule(id, to))}
        />
        <Button
          variant="ghost"
          aria-label={`Rename ${title}`}
          onClick={() => setIsRenaming(!isRenaming)}
        >
          Rename
        </Button>
        <Button
          variant="ghost"
          aria-label={`Remove ${title}`}
          disabled={change.isPending}
          onClick={() => {
            if (window.confirm(`Remove "${title}" and its lessons?`)) {
              change.mutate(() => api.managedCourses.removeModule(id));
            }
          }}
        >
          Remove
        </Button>
      </div>
      {change.error && <Message tone="error">{errorMessage(change.error)}</Message>}
      {isRenaming && (
        <TitleForm
          label="New title"
          submitLabel="Save title"
          courseId={courseId}
          value={title}
          save={(next) => api.managedCourses.renameModule(id, next)}
          onSaved={() => setIsRenaming(false)}
        />
      )}
      {lessons.length > 0 && (
        <ol className="divide-y rounded-md border">
          {lessons.map((lesson, index) => (
            <LessonItem
              key={lesson.id}
              courseId={courseId}
              lesson={lesson}
              position={index + 1}
              count={lessons.length}
            />
          ))}
        </ol>
      )}
      {isAdding ? (
        <LessonForm
          courseId={courseId}
          submitLabel="Create lesson"
          save={(input) => api.managedCourses.addLesson(id, input)}
          onClose={() => setIsAdding(false)}
        />
      ) : (
        <Button
          variant="outline"
          className="justify-self-start"
          aria-label={`Add a lesson to ${title}`}
          onClick={() => setIsAdding(true)}
        >
          Add a lesson
        </Button>
      )}
    </Card>
  );
}

interface LessonItemProps {
  courseId: string;
  lesson: ManagedLesson;
  position: number;
  count: number;
}

function LessonItem({ courseId, lesson, position, count }: LessonItemProps) {
  const { id, title, isPreview, resources } = lesson;
  const [isOpen, setIsOpen] = useState(false);
  const change = useCourseChange(courseId, (run: () => Promise<ManagedCourse>) => run());
  return (
    <li className="grid gap-3 px-3 py-2 text-sm">
      <div className="flex flex-wrap items-center gap-1">
        <span className="min-w-0 flex-1">
          {title}
          <span className="text-muted-foreground">
            {isPreview && ", preview"}
            {resources.length > 0 && `, materials: ${resources.length}`}
          </span>
        </span>
        <OrderButtons
          title={title}
          position={position}
          count={count}
          disabled={change.isPending}
          onMove={(to) => change.mutate(() => api.managedCourses.moveLesson(id, to))}
        />
        <Button
          variant="ghost"
          aria-label={`${isOpen ? "Close" : "Edit"} ${title}`}
          aria-expanded={isOpen}
          onClick={() => setIsOpen(!isOpen)}
        >
          {isOpen ? "Close" : "Edit"}
        </Button>
        <Button
          variant="ghost"
          aria-label={`Remove ${title}`}
          disabled={change.isPending}
          onClick={() => {
            if (window.confirm(`Remove "${title}"?`)) {
              change.mutate(() => api.managedCourses.removeLesson(id));
            }
          }}
        >
          Remove
        </Button>
      </div>
      {change.error && <Message tone="error">{errorMessage(change.error)}</Message>}
      {isOpen && (
        <>
          <LessonForm
            courseId={courseId}
            submitLabel="Save lesson"
            lesson={lesson}
            save={(input) => api.managedCourses.saveLesson(id, input)}
          />
          <Materials courseId={courseId} lesson={lesson} />
        </>
      )}
    </li>
  );
}

interface LessonFormProps {
  courseId: string;
  submitLabel: string;
  lesson?: ManagedLesson;
  save: (input: CourseLessonInput) => Promise<ManagedCourse>;
  onClose?: () => void;
}

function LessonForm({ courseId, submitLabel, lesson, save, onClose }: LessonFormProps) {
  const [draft, setDraft] = useState({
    title: lesson?.title ?? "",
    content: lesson?.content ?? "",
    isPreview: lesson?.isPreview ?? false,
  });
  const [checked, setChecked] = useState(false);
  const change = useCourseChange(courseId, save);
  const result = courseLessonSchema.safeParse({ ...draft, content: draft.content.trim() || null });
  const problems = checked ? problemsOf(result.error) : {};
  const set = (changes: Partial<typeof draft>) => {
    change.reset();
    setDraft({ ...draft, ...changes });
  };
  return (
    <div className="grid gap-4">
      <InputField
        label="Lesson title"
        maxLength={150}
        value={draft.title}
        error={problems.title}
        onChange={(event) => set({ title: event.target.value })}
      />
      <TextAreaField
        label="Text (Markdown, for example **bold**, # heading, - list)"
        rows={10}
        maxLength={50_000}
        value={draft.content}
        error={problems.content}
        onChange={(event) => set({ content: event.target.value })}
      />
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draft.isPreview}
          onChange={(event) => set({ isPreview: event.target.checked })}
        />
        Preview: signed-in visitors can open this lesson without enrolling
      </label>
      {!lesson && (
        <p className="text-sm text-muted-foreground">
          You can add files and links once the lesson is created.
        </p>
      )}
      {change.error && <Message tone="error">{errorMessage(change.error)}</Message>}
      {change.isSuccess && <Message tone="success">Lesson saved.</Message>}
      <div className="flex gap-3">
        <Button
          disabled={change.isPending}
          onClick={() => {
            setChecked(true);
            if (result.success) change.mutate(result.data, { onSuccess: () => onClose?.() });
          }}
        >
          {submitLabel}
        </Button>
        {onClose && (
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
        )}
      </div>
    </div>
  );
}
