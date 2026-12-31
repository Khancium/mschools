"use client";

import {
  LANGUAGE_LEVELS,
  LESSON_DURATIONS,
  QUALIFICATION_TYPES,
  STUDENT_GROUPS,
  TEACHING_FORMATS,
} from "@mschools/constants";
import type { TutorApplication } from "@mschools/types";
import { applicationSubmissionSchema, type SaveApplicationInput } from "@mschools/validation";
import { useMutation } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { DocumentUpload } from "@/components/document-upload";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { CheckboxGroup, InputField, SelectField, TextAreaField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import {
  languageLevelLabel,
  qualificationTypeLabel,
  studentGroupLabel,
  teachingFormatLabel,
} from "@/lib/labels";
import { countryOptions, useLanguages, useSpecializations } from "@/lib/options";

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
  const problems: Record<string, string> = {};
  for (const { path, message } of result.error?.issues ?? []) problems[path.join(".")] ??= message;
  if (!hasCv) problems.documents = "Upload your CV";
  return problems;
}

interface ApplicationFormProps {
  application: TutorApplication;
  onChange: (application: TutorApplication) => void;
}

export function ApplicationForm({ application, onChange }: ApplicationFormProps) {
  const [step, setStep] = useState<Step>("Personal");
  const [content, setContent] = useState(() => contentOf(application));
  const [checked, setChecked] = useState(false);
  const languages = useLanguages();
  const specializations = useSpecializations();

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
  const error = save.error ?? submit.error ?? languages.error ?? specializations.error;
  if (!languages.data || !specializations.data) {
    return error ? <Message tone="error">{errorMessage(error)}</Message> : <Loading />;
  }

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
        {step === "Teaching" && (
          <TeachingStep
            {...fields}
            languages={languages.data}
            specializations={specializations.data}
          />
        )}
        {step === "Education" && <EducationStep {...fields} />}
        {step === "Documents" && (
          <>
            {problems.documents && <Message tone="error">{problems.documents}</Message>}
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

const replaceAt = <T,>(items: T[], index: number, changes: Partial<T>) =>
  items.map((item, position) => (position === index ? { ...item, ...changes } : item));
const removeAt = <T,>(items: T[], index: number) =>
  items.filter((_item, position) => position !== index);

function TeachingStep({
  content: { teaching },
  problems,
  set,
  languages,
  specializations,
}: StepProps & {
  languages: { code: string; name: string }[];
  specializations: { id: string; name: string }[];
}) {
  const update = (changes: Partial<Content["teaching"]>) =>
    set({ teaching: { ...teaching, ...changes } });
  const languageOptions = (
    <>
      <option value="">Choose a language</option>
      {languages.map(({ code, name }) => (
        <option key={code} value={code}>
          {name}
        </option>
      ))}
    </>
  );
  return (
    <div className="grid gap-6">
      <Rows
        title="Languages you teach"
        error={problems["teaching.languagesTaught"]}
        addLabel="Add a language you teach"
        onAdd={() =>
          update({ languagesTaught: [...teaching.languagesTaught, { code: "", dialects: [] }] })
        }
      >
        {teaching.languagesTaught.map(({ code, dialects }, index) => (
          <Row
            key={index}
            onRemove={() => update({ languagesTaught: removeAt(teaching.languagesTaught, index) })}
          >
            <SelectField
              label="Language taught"
              value={code}
              error={problems[`teaching.languagesTaught.${index}.code`]}
              onChange={(event) =>
                update({
                  languagesTaught: replaceAt(teaching.languagesTaught, index, {
                    code: event.target.value,
                  }),
                })
              }
            >
              {languageOptions}
            </SelectField>
            <DialectsField
              dialects={dialects}
              error={problems[`teaching.languagesTaught.${index}.dialects`]}
              onChange={(value) =>
                update({
                  languagesTaught: replaceAt(teaching.languagesTaught, index, { dialects: value }),
                })
              }
            />
          </Row>
        ))}
      </Rows>
      <Rows
        title="Languages you speak"
        error={problems["teaching.languagesSpoken"]}
        addLabel="Add a language you speak"
        onAdd={() =>
          update({
            languagesSpoken: [...teaching.languagesSpoken, { code: "", level: "NATIVE" }],
          })
        }
      >
        {teaching.languagesSpoken.map(({ code, level }, index) => (
          <Row
            key={index}
            onRemove={() => update({ languagesSpoken: removeAt(teaching.languagesSpoken, index) })}
          >
            <SelectField
              label="Language spoken"
              value={code}
              error={problems[`teaching.languagesSpoken.${index}.code`]}
              onChange={(event) =>
                update({
                  languagesSpoken: replaceAt(teaching.languagesSpoken, index, {
                    code: event.target.value,
                  }),
                })
              }
            >
              {languageOptions}
            </SelectField>
            <SelectField
              label="Level"
              value={level}
              onChange={(event) =>
                update({
                  languagesSpoken: replaceAt(teaching.languagesSpoken, index, {
                    level: event.target.value as typeof level,
                  }),
                })
              }
            >
              {LANGUAGE_LEVELS.map((value) => (
                <option key={value} value={value}>
                  {languageLevelLabel[value]}
                </option>
              ))}
            </SelectField>
          </Row>
        ))}
      </Rows>
      <CheckboxGroup
        label="Specializations"
        error={problems["teaching.specializationIds"]}
        options={specializations.map(({ id, name }) => ({ value: id, label: name }))}
        value={teaching.specializationIds}
        onChange={(specializationIds) => update({ specializationIds })}
      />
      <CheckboxGroup
        label="Preferred students"
        error={problems["teaching.studentGroups"]}
        options={STUDENT_GROUPS.map((value) => ({ value, label: studentGroupLabel[value] }))}
        value={teaching.studentGroups}
        onChange={(studentGroups) => update({ studentGroups })}
      />
      <InputField
        label="Years of teaching experience"
        type="number"
        min={0}
        max={80}
        value={teaching.experienceYears ?? ""}
        error={problems["teaching.experienceYears"]}
        onChange={(event) => {
          const { value } = event.target;
          update({ experienceYears: value === "" ? null : Math.trunc(Number(value)) });
        }}
      />
      <TextAreaField
        label="Teaching methodology"
        maxLength={5000}
        value={teaching.methodology}
        error={problems["teaching.methodology"]}
        onChange={(event) => update({ methodology: event.target.value })}
      />
    </div>
  );
}

/** Keeps what is typed, so a trailing comma does not disappear while writing. */
function DialectsField({
  dialects,
  error,
  onChange,
}: {
  dialects: string[];
  error: string | undefined;
  onChange: (dialects: string[]) => void;
}) {
  const [text, setText] = useState(dialects.join(", "));
  return (
    <InputField
      label="Dialects, separated by commas (optional)"
      value={text}
      error={error}
      onChange={(event) => {
        setText(event.target.value);
        onChange(
          event.target.value
            .split(",")
            .map((item) => item.trim())
            .filter(Boolean),
        );
      }}
    />
  );
}

function EducationStep({ content: { education }, problems, set }: StepProps) {
  const update = (index: number, changes: Partial<Content["education"][number]>) =>
    set({ education: replaceAt(education, index, changes) });
  return (
    <Rows
      title="Education and qualifications"
      error={problems.education}
      addLabel="Add a qualification"
      onAdd={() =>
        set({
          education: [
            ...education,
            { type: "DEGREE", title: "", institution: "", startedOn: null, completedOn: null },
          ],
        })
      }
    >
      {education.map((item, index) => (
        <Row key={index} onRemove={() => set({ education: removeAt(education, index) })}>
          <SelectField
            label="Type"
            value={item.type}
            onChange={(event) => update(index, { type: event.target.value as typeof item.type })}
          >
            {QUALIFICATION_TYPES.map((value) => (
              <option key={value} value={value}>
                {qualificationTypeLabel[value]}
              </option>
            ))}
          </SelectField>
          <InputField
            label="Title"
            maxLength={200}
            value={item.title}
            error={problems[`education.${index}.title`]}
            onChange={(event) => update(index, { title: event.target.value })}
          />
          <InputField
            label="Institution"
            maxLength={200}
            value={item.institution}
            error={problems[`education.${index}.institution`]}
            onChange={(event) => update(index, { institution: event.target.value })}
          />
          <InputField
            label="Start date (optional)"
            type="date"
            value={item.startedOn ?? ""}
            error={problems[`education.${index}.startedOn`]}
            onChange={(event) => update(index, { startedOn: textOrNull(event.target.value) })}
          />
          <InputField
            label="Completion date (optional)"
            type="date"
            value={item.completedOn ?? ""}
            error={problems[`education.${index}.completedOn`]}
            onChange={(event) => update(index, { completedOn: textOrNull(event.target.value) })}
          />
        </Row>
      ))}
    </Rows>
  );
}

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

function Rows({
  title,
  error,
  addLabel,
  onAdd,
  children,
}: {
  title: string;
  error: string | undefined;
  addLabel: string;
  onAdd: () => void;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-3">
      <h3 className="text-sm font-medium">{title}</h3>
      {children}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button variant="outline" className="justify-self-start" onClick={onAdd}>
        {addLabel}
      </Button>
    </section>
  );
}

function Row({ onRemove, children }: { onRemove: () => void; children: React.ReactNode }) {
  return (
    <div className="grid gap-3 rounded-md border p-4 sm:grid-cols-2">
      {children}
      <Button variant="ghost" className="justify-self-start self-end" onClick={onRemove}>
        Remove
      </Button>
    </div>
  );
}
