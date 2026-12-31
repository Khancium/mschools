"use client";

import { COURSE_LEVELS, type CourseLevel } from "@mschools/constants";
import type { ManagedCourse } from "@mschools/types";
import { type CourseInput, courseSchema } from "@mschools/validation";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputField, SelectField, TextAreaField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { errorMessage } from "@/lib/api";
import { courseLevelLabel } from "@/lib/labels";
import { useCourseCategories, useLanguages } from "@/lib/options";
import { problemsOf } from "@/lib/problems";

interface CourseDetailsFormProps {
  title: string;
  submitLabel: string;
  course?: ManagedCourse;
  save: (input: CourseInput) => Promise<ManagedCourse>;
  onSaved: (course: ManagedCourse) => void;
}

export function CourseDetailsForm({
  title,
  submitLabel,
  course,
  save,
  onSaved,
}: CourseDetailsFormProps) {
  const categories = useCourseCategories();
  const languages = useLanguages();
  const [draft, setDraft] = useState({
    title: course?.title ?? "",
    description: course?.description ?? "",
    categoryId: course?.categoryId ?? "",
    languageCode: course?.languageCode ?? "",
    level: course?.level ?? ("" as CourseLevel | ""),
    objectives: course?.objectives.join("\n") ?? "",
  });
  const [checked, setChecked] = useState(false);
  const saving = useMutation({ mutationFn: save, onSuccess: onSaved });
  const loadError = categories.error ?? languages.error;
  if (loadError) return <Message tone="error">{errorMessage(loadError)}</Message>;
  if (!categories.data || !languages.data) return <Loading />;

  const result = courseSchema.safeParse({
    ...draft,
    objectives: draft.objectives.split("\n").filter((line) => line.trim()),
  });
  const problems = checked ? problemsOf(result.error) : {};
  const objectiveProblem = Object.entries(problems).find(([path]) => path.startsWith("objectives"));
  const set = (changes: Partial<typeof draft>) => {
    saving.reset();
    setDraft({ ...draft, ...changes });
  };
  return (
    <Card title={title}>
      <InputField
        label="Course title"
        maxLength={150}
        value={draft.title}
        error={problems.title}
        onChange={(event) => set({ title: event.target.value })}
      />
      <TextAreaField
        label="Course description"
        maxLength={5000}
        value={draft.description}
        error={problems.description}
        onChange={(event) => set({ description: event.target.value })}
      />
      <div className="grid gap-4 sm:grid-cols-3">
        <SelectField
          label="Category"
          value={draft.categoryId}
          error={problems.categoryId}
          onChange={(event) => set({ categoryId: event.target.value })}
        >
          <option value="">Choose…</option>
          {categories.data.map(({ id, name }) => (
            <option key={id} value={id}>
              {name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Language"
          value={draft.languageCode}
          error={problems.languageCode}
          onChange={(event) => set({ languageCode: event.target.value })}
        >
          <option value="">Choose…</option>
          {languages.data.map(({ code, name }) => (
            <option key={code} value={code}>
              {name}
            </option>
          ))}
        </SelectField>
        <SelectField
          label="Level"
          value={draft.level}
          error={problems.level}
          onChange={(event) => set({ level: event.target.value as CourseLevel })}
        >
          <option value="">Choose…</option>
          {COURSE_LEVELS.map((level) => (
            <option key={level} value={level}>
              {courseLevelLabel[level]}
            </option>
          ))}
        </SelectField>
      </div>
      <TextAreaField
        label="What students will learn (one point per line)"
        value={draft.objectives}
        error={objectiveProblem?.[1]}
        onChange={(event) => set({ objectives: event.target.value })}
      />
      {saving.error && <Message tone="error">{errorMessage(saving.error)}</Message>}
      {saving.isSuccess && <Message tone="success">Course details saved.</Message>}
      <Button
        className="justify-self-start"
        disabled={saving.isPending}
        onClick={() => {
          setChecked(true);
          if (result.success) saving.mutate(result.data);
        }}
      >
        {submitLabel}
      </Button>
    </Card>
  );
}
