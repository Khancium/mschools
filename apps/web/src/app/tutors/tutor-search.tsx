"use client";

import type { TutorCard } from "@mschools/types";
import { formatMoney, type TutorListQuery } from "@mschools/validation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { Avatar } from "@/components/avatar";
import { Pager } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { InputField, SelectField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { useLanguages, useServiceCategories, useSpecializations } from "@/lib/options";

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
      <form onSubmit={applyFilters} className="grid items-end gap-4 sm:grid-cols-2 md:grid-cols-3">
        <InputField label="Name or keyword" name="search" type="search" maxLength={100} />
        <Filter
          label="Language"
          name="language"
          options={languages.data?.map(({ code, name }) => ({ value: code, label: name }))}
        />
        <Filter
          label="Specialization"
          name="specializationId"
          options={byId(specializations.data)}
        />
        <Filter label="Type of lesson" name="categoryId" options={byId(categories.data)} />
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
              <Result key={tutor.slug} tutor={tutor} />
            ))}
          </ul>
          <Pager meta={data.meta} onPage={(page) => setFilters({ ...filters, page })} />
        </>
      )}
    </>
  );
}

function Filter({
  label,
  name,
  options = [],
}: {
  label: string;
  name: string;
  options: { value: string; label: string }[] | undefined;
}) {
  return (
    <SelectField label={label} name={name}>
      <option value="">Any</option>
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </SelectField>
  );
}

function Result({ tutor }: { tutor: TutorCard }) {
  return (
    <li className="flex flex-wrap items-start gap-4 rounded-xl border bg-card p-6">
      <Avatar url={tutor.avatarUrl} name={tutor.fullName} />
      <div className="grid min-w-0 flex-1 gap-1 text-sm">
        <Link href={`/tutors/${tutor.slug}`} className="text-lg font-semibold underline">
          {tutor.fullName}
        </Link>
        {tutor.headline && <p>{tutor.headline}</p>}
        <p className="text-muted-foreground">
          Teaches {tutor.languagesTaught.map(({ name }) => name).join(", ") || "—"}
        </p>
        <p className="text-muted-foreground">{tutor.specializations.join(", ")}</p>
      </div>
      <div className="grid gap-1 text-sm">
        {tutor.fromPriceMinor !== null && (
          <p>
            from{" "}
            <strong className="text-lg">{formatMoney(tutor.fromPriceMinor, tutor.currency)}</strong>
          </p>
        )}
        {tutor.offersTrial && <p>Free trial</p>}
      </div>
    </li>
  );
}
