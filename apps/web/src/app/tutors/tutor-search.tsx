"use client";

import type { TutorListQuery } from "@mschools/validation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Pager } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { FilterField, InputField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { useLanguages, useServiceCategories, useSpecializations } from "@/lib/options";
import { Recommendations } from "./recommendations";
import { TutorResult } from "./tutor-result";

export function TutorSearch() {
  const [filters, setFilters] = useState<Partial<TutorListQuery>>({ page: 1 });
  const languages = useLanguages();
  const specializations = useSpecializations();
  const categories = useServiceCategories();
  const { data, error } = useQuery({
    queryKey: ["tutors", filters],
    queryFn: () => api.tutors(filters),
    placeholderData: keepPreviousData,
  });

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const text = (name: string) => String(values.get(name) ?? "").trim() || undefined;
    setFilters({
      page: 1,
      search: text("search"),
      language: text("language"),
      specializationId: text("specializationId"),
      categoryId: text("categoryId"),
    });
  };
  const byId = (items: { id: string; name: string }[] | undefined) =>
    items?.map(({ id, name }) => ({ value: id, label: name }));

  return (
    <>
      <Recommendations />
      <form onSubmit={applyFilters} className="grid items-end gap-4 sm:grid-cols-2 md:grid-cols-3">
        <InputField label="Name or keyword" name="search" type="search" maxLength={100} />
        <FilterField
          label="Language"
          name="language"
          options={languages.data?.map(({ code, name }) => ({ value: code, label: name }))}
        />
        <FilterField
          label="Specialization"
          name="specializationId"
          options={byId(specializations.data)}
        />
        <FilterField label="Type of lesson" name="categoryId" options={byId(categories.data)} />
        <Button type="submit" className="justify-self-start">
          Search
        </Button>
      </form>
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      {!data && !error && <Loading />}
      {data && (
        <>
          {data.data.length === 0 && (
            <p className="text-sm text-muted-foreground">No tutors match.</p>
          )}
          <ul className="grid gap-4">
            {data.data.map((tutor) => (
              <TutorResult key={tutor.slug} tutor={tutor} />
            ))}
          </ul>
          <Pager meta={data.meta} onPage={(page) => setFilters({ ...filters, page })} />
        </>
      )}
    </>
  );
}
