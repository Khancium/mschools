"use client";

import type { Language } from "@mschools/types";
import { useMemo } from "react";
import type { FieldErrors, FieldPath, FieldValues, UseFormRegister } from "react-hook-form";
import { InputField, SelectField } from "@/components/ui/field";
import { countryOptions, localTimeZone, timeZoneOptions } from "@/lib/options";

interface PersonalValues extends FieldValues {
  fullName: string;
  countryCode: string;
  preferredLanguage: string;
  timeZone: string;
}

interface PersonalFieldsProps<T extends PersonalValues> {
  register: UseFormRegister<T>;
  errors: FieldErrors<PersonalValues>;
  languages: Language[];
  savedTimeZone?: string;
}

/** The details that registration and the profile page share. */
export function PersonalFields<T extends PersonalValues>({
  register,
  errors,
  languages,
  savedTimeZone,
}: PersonalFieldsProps<T>) {
  const countries = useMemo(() => countryOptions(), []);
  const zones = useMemo(() => timeZoneOptions(savedTimeZone, localTimeZone()), [savedTimeZone]);
  const field = (name: keyof PersonalValues & string) => register(name as FieldPath<T>);
  return (
    <>
      <InputField
        label="Full name"
        autoComplete="name"
        error={errors.fullName?.message}
        {...field("fullName")}
      />
      <SelectField label="Country" error={errors.countryCode?.message} {...field("countryCode")}>
        <option value="">Choose a country</option>
        {countries.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </SelectField>
      <SelectField
        label="Preferred language"
        error={errors.preferredLanguage?.message}
        {...field("preferredLanguage")}
      >
        {languages.map(({ code, name }) => (
          <option key={code} value={code}>
            {name}
          </option>
        ))}
      </SelectField>
      <SelectField label="Time zone" error={errors.timeZone?.message} {...field("timeZone")}>
        {zones.map((zone) => (
          <option key={zone}>{zone}</option>
        ))}
      </SelectField>
    </>
  );
}
