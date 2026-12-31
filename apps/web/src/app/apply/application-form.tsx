"use client";

import { LESSON_DURATIONS, STUDENT_GROUPS, TEACHING_FORMATS } from "@mschools/constants";
import type { TutorApplication } from "@mschools/types";
import { applicationSubmissionSchema, type SaveApplicationInput } from "@mschools/validation";
import { useMutation } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { DocumentUpload } from "@/components/document-upload";
import { QualificationFields, TeachingFields } from "@/components/teaching-fields";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CheckboxGroup, InputField, SelectField, TextAreaField } from "@/components/ui/field";
import { Message } from "@/components/ui/message";
import { useAiEnabled } from "@/lib/ai";
import { api, errorMessage } from "@/lib/api";
import { studentGroupLabel, teachingFormatLabel } from "@/lib/labels";
import { countryOptions } from "@/lib/options";
import { problemsOf } from "@/lib/problems";

type Content = Required<SaveApplicationInput>;

const STEPS = ["Personal", "Teaching", "Education", "Documents", "Preferences"] as const;
type Step = (typeof STEPS)[number];

/** The step on which each part of the application is entered. */
const stepOf: Record<string, Step> = {
  teaching: "Teaching",
  education: "Education",
  documents: "Documents",
  preferences: "Preferences",
  biography: "Preferences",
};

const contentOf = (application: TutorApplication): Content => ({
  fullName: application.fullName,
  dateOfBirth: application.dateOfBirth,
  countryCode: application.countryCode,
  city: application.city,
  phone: application.phone,
  teaching: application.teaching,
  education: application.education,
  preferences: application.preferences,
  biography: application.biography,
});

/** The first problem for each field, by its path, such as "education.0.title". */
function findProblems(content: Content, hasCv: boolean): Record<string, string> {
  const result = applicationSubmissionSchema.safeParse(content);
  const problems = problemsOf(result.error);
  if (!hasCv) problems.documents = "Upload your CV";
  return problems;
}

interface ApplicationFormProps {
  application: TutorApplication;
  onChange: (application: TutorApplication) => void;
}

export function ApplicationForm({ application, onChange }: ApplicationFormProps) {
  const isAiEnabled = useAiEnabled();
  const [step, setStep] = useState<Step>("Personal");
  const [content, setContent] = useState(() => contentOf(application));
  const [checked, setChecked] = useState(false);

  const hasCv = application.documents.some(({ type }) => type === "CV");
  const problems = checked ? findProblems(content, hasCv) : {};
  const hasProblems = (name: Step) =>
    Object.keys(problems).some((path) => (stepOf[path.split(".")[0]!] ?? "Personal") === name);

  const save = useMutation({
    mutationFn: () => api.applications.save(application.id, content),
    onSuccess: onChange,
  });
  const submit = useMutation({
    mutationFn: async () => {
      await api.applications.save(application.id, content);
      return api.applications.submit(application.id);
    },
    onSuccess: onChange,
  });
  const isPending = save.isPending || submit.isPending;

  const set = (changes: Partial<Content>) => {
    save.reset();
    submit.reset();
    setContent((current) => ({ ...current, ...changes }));
  };
  const goTo = (next: Step) => save.mutate(undefined, { onSuccess: () => setStep(next) });
  const trySubmit = () => {
    setChecked(true);
    const found = Object.keys(findProblems(content, hasCv));
    if (found.length === 0) submit.mutate();
  };

  const index = STEPS.indexOf(step);
  const error = save.error ?? submit.error;

  const fields = { content, problems, set };
  return (
    <>
      <nav aria-label="Application steps" className="flex flex-wrap gap-2">
        {STEPS.map((name, position) => (
          <Button
            key={name}
            variant={name === step ? "default" : "outline"}
            aria-current={name === step ? "step" : undefined}
            disabled={isPending}
            onClick={() => goTo(name)}
          >
            {position + 1}. {name}
            {hasProblems(name) && " (incomplete)"}
          </Button>
        ))}
      </nav>
      <Card title={step}>
        {step === "Personal" && <PersonalStep {...fields} />}
        {step === "Teaching" && <TeachingStep {...fields} />}
        {step === "Education" && <EducationStep {...fields} />}
        {step === "Documents" && (
          <>
            {problems.documents && <Message tone="error">{problems.documents}</Message>}
            {isAiEnabled && (
              <p className="text-sm text-muted-foreground">
                Administrators may send your CV to an AI service for a summary. People read your
                application and make every decision.
              </p>
            )}
            <DocumentUpload application={application} onChange={onChange} />
          </>
        )}
        {step === "Preferences" && <PreferencesStep {...fields} />}
      </Card>
      {Object.keys(problems).length > 0 && (
        <Message tone="error">
          Some information is missing. Check the steps marked “incomplete”.
        </Message>
      )}
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      {save.isSuccess && <Message tone="success">Draft saved.</Message>}
      <div className="flex flex-wrap gap-3">
        {index > 0 && (
          <Button variant="outline" disabled={isPending} onClick={() => goTo(STEPS[index - 1]!)}>
            Back
          </Button>
        )}
        <Button variant="outline" disabled={isPending} onClick={() => save.mutate()}>
          Save draft
        </Button>
        {index < STEPS.length - 1 ? (
          <Button disabled={isPending} onClick={() => goTo(STEPS[index + 1]!)}>
            Continue
          </Button>
        ) : (
          <Button disabled={isPending} onClick={trySubmit}>
            Submit application
          </Button>
        )}
      </div>
    </>
  );
}

interface StepProps {
  content: Content;
  problems: Record<string, string>;
  set: (changes: Partial<Content>) => void;
}

/** Empty inputs are stored as null, which means "not entered yet". */
const textOrNull = (value: string) => value || null;

function PersonalStep({ content, problems, set }: StepProps) {
  const countries = useMemo(() => countryOptions(), []);
  const text = (name: "fullName" | "city" | "phone" | "dateOfBirth") => ({
    value: content[name] ?? "",
    error: problems[name],
    onChange: (event: { target: { value: string } }) =>
      set({ [name]: textOrNull(event.target.value) }),
  });
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <InputField label="Full name" autoComplete="name" maxLength={120} {...text("fullName")} />
      <InputField label="Date of birth" type="date" autoComplete="bday" {...text("dateOfBirth")} />
      <SelectField
        label="Country"
        value={content.countryCode ?? ""}
        error={problems.countryCode}
        onChange={(event) => set({ countryCode: textOrNull(event.target.value) })}
      >
        <option value="">Choose a country</option>
        {countries.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <InputField label="City" autoComplete="address-level2" maxLength={120} {...text("city")} />
      <InputField label="Phone" type="tel" autoComplete="tel" maxLength={20} {...text("phone")} />
      <p className="self-end text-sm text-muted-foreground">
        Reviewers also see your profile picture. You can add one on the Profile page.
      </p>
    </div>
  );
}

function TeachingStep({ content: { teaching }, problems, set }: StepProps) {
  const update = (changes: Partial<Content["teaching"]>) =>
    set({ teaching: { ...teaching, ...changes } });
  return (
    <div className="grid gap-6">
      <TeachingFields
        value={teaching}
        problem={(path) => problems[`teaching.${path}`]}
        onChange={update}
      />
      <CheckboxGroup
        label="Preferred students"
        error={problems["teaching.studentGroups"]}
        options={STUDENT_GROUPS.map((value) => ({ value, label: studentGroupLabel[value] }))}
        value={teaching.studentGroups}
        onChange={(studentGroups) => update({ studentGroups })}
      />
    </div>
  );
}

const blankQualification: Content["education"][number] = {
  type: "DEGREE",
  title: "",
  institution: "",
  startedOn: null,
  completedOn: null,
};

const EducationStep = ({ content: { education }, problems, set }: StepProps) => (
  <QualificationFields
    items={education}
    blank={blankQualification}
    problem={(path) => problems[path ? `education.${path}` : "education"]}
    onChange={(items) => set({ education: items })}
  />
);

function PreferencesStep({ content: { preferences, biography }, problems, set }: StepProps) {
  const update = (changes: Partial<Content["preferences"]>) =>
    set({ preferences: { ...preferences, ...changes } });
  return (
    <div className="grid gap-6">
      <SelectField
        label="Teaching format"
        value={preferences.teachingFormat ?? ""}
        error={problems["preferences.teachingFormat"]}
        onChange={(event) =>
          update({
            teachingFormat: (event.target.value || null) as typeof preferences.teachingFormat,
          })
        }
      >
        <option value="">Choose a format</option>
        {TEACHING_FORMATS.map((value) => (
          <option key={value} value={value}>
            {teachingFormatLabel[value]}
          </option>
        ))}
      </SelectField>
      <CheckboxGroup
        label="Lesson lengths"
        error={problems["preferences.lessonDurations"]}
        options={LESSON_DURATIONS.map((value) => ({ value, label: `${value} minutes` }))}
        value={preferences.lessonDurations}
        onChange={(lessonDurations) => update({ lessonDurations })}
      />
      <TextAreaField
        label="When are you usually available? (optional)"
        rows={3}
        maxLength={1000}
        value={preferences.availability}
        onChange={(event) => update({ availability: event.target.value })}
      />
      <TextAreaField
        label="Biography for students"
        maxLength={5000}
        value={biography ?? ""}
        error={problems.biography}
        onChange={(event) => set({ biography: textOrNull(event.target.value) })}
      />
    </div>
  );
}
