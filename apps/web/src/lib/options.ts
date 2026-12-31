import { COUNTRY_CODES } from "@mschools/constants";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";

/** Browser-only values, so read them after data has loaded, never during prerendering. */
export const countryOptions = () => {
  const names = new Intl.DisplayNames("en", { type: "region" });
  return COUNTRY_CODES.map((code) => ({ value: code, label: names.of(code) ?? code })).sort(
    (a, b) => a.label.localeCompare(b.label),
  );
};

export const localTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

/** Keeps a saved zone selectable even if this browser lists it under another name. */
export const timeZoneOptions = (...include: (string | undefined)[]) =>
  [
    ...new Set([
      ...include.filter((zone) => zone !== undefined),
      ...Intl.supportedValuesOf("timeZone"),
    ]),
  ].sort();

export const useLanguages = () =>
  useQuery({ queryKey: ["languages"], queryFn: api.languages, staleTime: Infinity });

export const useSpecializations = () =>
  useQuery({ queryKey: ["specializations"], queryFn: api.specializations, staleTime: Infinity });

export const useServiceCategories = () =>
  useQuery({
    queryKey: ["service-categories"],
    queryFn: api.serviceCategories,
    staleTime: Infinity,
  });

export const useCourseCategories = () =>
  useQuery({
    queryKey: ["course-categories"],
    queryFn: api.courseCategories,
    staleTime: Infinity,
  });
