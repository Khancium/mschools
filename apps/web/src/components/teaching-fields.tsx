"use client";

import { LANGUAGE_LEVELS, QUALIFICATION_TYPES } from "@mschools/constants";
import type { EducationDraft, TeachingDraft } from "@mschools/validation";
import { type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { CheckboxGroup, InputField, SelectField, TextAreaField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { errorMessage } from "@/lib/api";
import { languageLevelLabel, qualificationTypeLabel } from "@/lib/labels";
import { useLanguages, useSpecializations } from "@/lib/options";

/** The message for a field, by its path within the edited value. */
type Problem = (path: string) => string | undefined;

type Teaching = Omit<TeachingDraft, "studentGroups">;
interface TeachingFieldsProps {
  value: Teaching;
  problem: Problem;
  onChange: (changes: Partial<Teaching>) => void;
}

const textOrNull = (value: string) => value || null;
const replaceAt = <T,>(items: T[], index: number, changes: Partial<T>) =>
  items.map((item, position) => (position === index ? { ...item, ...changes } : item));
const removeAt = <T,>(items: T[], index: number) =>
  items.filter((_item, position) => position !== index);

/** The teaching details that an application and a tutor profile share. */
export function TeachingFields({
  value: teaching,
  problem,
  onChange: update,
}: TeachingFieldsProps) {
  const languages = useLanguages();
  const specializations = useSpecializations();
  const error = languages.error ?? specializations.error;
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!languages.data || !specializations.data) return <Loading />;
  const languageOptions = (
    <>
      <option value="">Choose a language</option>
      {languages.data.map(({ code, name }) => (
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
        error={problem("languagesTaught")}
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
              error={problem(`languagesTaught.${index}.code`)}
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
              error={problem(`languagesTaught.${index}.dialects`)}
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
        error={problem("languagesSpoken")}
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
              error={problem(`languagesSpoken.${index}.code`)}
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
        error={problem("specializationIds")}
        options={specializations.data.map(({ id, name }) => ({ value: id, label: name }))}
        value={teaching.specializationIds}
        onChange={(specializationIds) => update({ specializationIds })}
      />
      <InputField
        label="Years of teaching experience"
        type="number"
        min={0}
        max={80}
        value={teaching.experienceYears ?? ""}
        error={problem("experienceYears")}
        onChange={(event) => {
          const { value } = event.target;
          update({ experienceYears: value === "" ? null : Math.trunc(Number(value)) });
        }}
      />
      <TextAreaField
        label="Teaching methodology"
        maxLength={5000}
        value={teaching.methodology}
        error={problem("methodology")}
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

interface QualificationFieldsProps<T extends EducationDraft> {
  items: T[];
  /** Starting values for a new entry. */
  blank: T;
  problem: Problem;
  onChange: (items: T[]) => void;
  /** Extra controls for one entry. */
  extra?: (item: T, update: (changes: Partial<T>) => void) => ReactNode;
}

export function QualificationFields<T extends EducationDraft>({
  items,
  blank,
  problem,
  onChange,
  extra,
}: QualificationFieldsProps<T>) {
  const update = (index: number, changes: Partial<EducationDraft>) =>
    onChange(replaceAt(items, index, changes as Partial<T>));
  return (
    <Rows
      title="Education and qualifications"
      error={problem("")}
      addLabel="Add a qualification"
      onAdd={() => onChange([...items, blank])}
    >
      {items.map((item, index) => (
        <Row key={index} onRemove={() => onChange(removeAt(items, index))}>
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
            error={problem(`${index}.title`)}
            onChange={(event) => update(index, { title: event.target.value })}
          />
          <InputField
            label="Institution"
            maxLength={200}
            value={item.institution}
            error={problem(`${index}.institution`)}
            onChange={(event) => update(index, { institution: event.target.value })}
          />
          <InputField
            label="Start date (optional)"
            type="date"
            value={item.startedOn ?? ""}
            error={problem(`${index}.startedOn`)}
            onChange={(event) => update(index, { startedOn: textOrNull(event.target.value) })}
          />
          <InputField
            label="Completion date (optional)"
            type="date"
            value={item.completedOn ?? ""}
            error={problem(`${index}.completedOn`)}
            onChange={(event) => update(index, { completedOn: textOrNull(event.target.value) })}
          />
          {extra?.(item, (changes) => onChange(replaceAt(items, index, changes)))}
        </Row>
      ))}
    </Rows>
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
  children: ReactNode;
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

function Row({ onRemove, children }: { onRemove: () => void; children: ReactNode }) {
  return (
    <div className="grid gap-3 rounded-md border p-4 sm:grid-cols-2">
      {children}
      <Button variant="ghost" className="justify-self-start self-end" onClick={onRemove}>
        Remove
      </Button>
    </div>
  );
}
