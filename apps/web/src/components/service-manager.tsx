"use client";

import { LESSON_DURATIONS, MAX_TRIAL_MINUTES } from "@mschools/constants";
import type { ServiceCategory, TutorService } from "@mschools/types";
import {
  basePriceSchema,
  formatMoney,
  parsePrice,
  priceText,
  type ServiceInput,
  serviceSchema,
} from "@mschools/validation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputField, SelectField, TextAreaField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { useServiceCategories } from "@/lib/options";
import { problemsOf } from "@/lib/problems";

function useServiceChange<T>(tutorId: string, change: (input: T) => Promise<TutorService[]>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (services) => {
      queryClient.setQueryData(["services", tutorId], services);
      return queryClient.invalidateQueries({ queryKey: ["tutors"] });
    },
  });
}

export function ServiceManager({ tutorId }: { tutorId: string }) {
  /** The ID of the service being edited, or "new". */
  const [editing, setEditing] = useState<string | null>(null);
  const categories = useServiceCategories();
  const services = useQuery({
    queryKey: ["services", tutorId],
    queryFn: () => api.services(tutorId),
  });
  const error = services.error ?? categories.error;
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!services.data || !categories.data) return <Loading />;

  const form = { tutorId, categories: categories.data, onClose: () => setEditing(null) };
  return (
    <>
      {services.data.length === 0 && editing === null && (
        <p className="text-sm text-muted-foreground">
          No services yet. Students find a tutor in the search once a service is active.
        </p>
      )}
      {services.data.map((service) =>
        editing === service.id ? (
          <ServiceForm key={service.id} {...form} service={service} />
        ) : (
          <ServiceCard
            key={service.id}
            tutorId={tutorId}
            service={service}
            category={categories.data.find(({ id }) => id === service.categoryId)?.name}
            onEdit={() => setEditing(service.id)}
          />
        ),
      )}
      {editing === "new" ? (
        <ServiceForm {...form} />
      ) : (
        <Button className="justify-self-start" onClick={() => setEditing("new")}>
          Add a service
        </Button>
      )}
    </>
  );
}

interface ServiceCardProps {
  tutorId: string;
  service: TutorService;
  category: string | undefined;
  onEdit: () => void;
}

function ServiceCard({ tutorId, service, category, onEdit }: ServiceCardProps) {
  const archive = useServiceChange(tutorId, () => api.archiveService(service.id));
  const { title, currency, isActive, durations } = service;
  return (
    <Card title={title} description={`${category ?? "Other"}, ${isActive ? "active" : "inactive"}`}>
      <ul className="grid gap-1 text-sm">
        {durations.map((item) => (
          <li key={item.id}>
            {item.durationMinutes} minutes:{" "}
            {item.basePriceMinor === 0 ? (
              "free trial"
            ) : (
              <>
                you receive {formatMoney(item.basePriceMinor, currency)}, students pay{" "}
                <strong>{formatMoney(item.studentPriceMinor, currency)}</strong>
              </>
            )}
          </li>
        ))}
      </ul>
      {archive.error && <Message tone="error">{errorMessage(archive.error)}</Message>}
      <div className="flex gap-3">
        <Button variant="outline" aria-label={`Edit ${title}`} onClick={onEdit}>
          Edit
        </Button>
        <Button
          variant="ghost"
          aria-label={`Delete ${title}`}
          disabled={archive.isPending}
          onClick={() => {
            if (window.confirm(`Delete "${title}"?`)) archive.mutate(undefined);
          }}
        >
          Delete
        </Button>
      </div>
    </Card>
  );
}

interface ServiceFormProps {
  tutorId: string;
  categories: ServiceCategory[];
  service?: TutorService;
  onClose: () => void;
}

function ServiceForm({ tutorId, categories, service, onClose }: ServiceFormProps) {
  const [draft, setDraft] = useState({
    categoryId: service?.categoryId ?? "",
    title: service?.title ?? "",
    description: service?.description ?? "",
    introduction: service?.introduction ?? "",
    isActive: service?.isActive ?? true,
  });
  /** The typed price of each lesson length on offer. */
  const [prices, setPrices] = useState<Record<number, string>>(() =>
    Object.fromEntries(
      (service?.durations ?? []).map((item) => [
        item.durationMinutes,
        priceText(item.basePriceMinor),
      ]),
    ),
  );
  const [checked, setChecked] = useState(false);
  const save = useServiceChange(tutorId, (input: ServiceInput) =>
    service ? api.updateService(service.id, input) : api.createService(tutorId, input),
  );

  const offered = LESSON_DURATIONS.filter((minutes) => prices[minutes] !== undefined);
  const result = serviceSchema.safeParse({
    ...draft,
    introduction: draft.introduction.trim() || null,
    durations: offered.map((durationMinutes) => ({
      durationMinutes,
      basePriceMinor: parsePrice(prices[durationMinutes]!),
    })),
  });
  const problems = checked ? problemsOf(result.error) : {};
  const text = (name: "title" | "description" | "introduction" | "categoryId") => ({
    value: draft[name],
    error: problems[name],
    onChange: (event: { target: { value: string } }) =>
      setDraft({ ...draft, [name]: event.target.value }),
  });

  return (
    <Card title={service ? "Edit service" : "New service"}>
      <InputField label="Title" maxLength={120} {...text("title")} />
      <SelectField label="Category" {...text("categoryId")}>
        <option value="">Choose a category</option>
        {categories.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </SelectField>
      <TextAreaField label="Description" maxLength={5000} {...text("description")} />
      <TextAreaField
        label="Introduction for new students (optional)"
        rows={3}
        maxLength={1000}
        {...text("introduction")}
      />
      <fieldset className="grid gap-3">
        <legend className="mb-1.5 text-sm font-medium">
          Lesson lengths and your prices in USD
        </legend>
        <p className="text-sm text-muted-foreground">
          Enter 0 for a free trial. A trial can last up to {MAX_TRIAL_MINUTES} minutes.
        </p>
        {LESSON_DURATIONS.map((minutes) => (
          <DurationPrice
            key={minutes}
            minutes={minutes}
            price={prices[minutes]}
            error={problems[`durations.${offered.indexOf(minutes)}.basePriceMinor`]}
            onChange={(price) =>
              setPrices(({ [minutes]: _previous, ...others }) =>
                price === undefined ? others : { ...others, [minutes]: price },
              )
            }
          />
        ))}
        {problems.durations && <p className="text-sm text-destructive">{problems.durations}</p>}
      </fieldset>
      <label className="flex items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={draft.isActive}
          onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })}
        />
        Active: students can see this service
      </label>
      {save.error && <Message tone="error">{errorMessage(save.error)}</Message>}
      <div className="flex gap-3">
        <Button
          disabled={save.isPending}
          onClick={() => {
            setChecked(true);
            if (result.success) save.mutate(result.data, { onSuccess: onClose });
          }}
        >
          Save service
        </Button>
        <Button variant="outline" onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Card>
  );
}

interface DurationPriceProps {
  minutes: number;
  /** Undefined while this length is not offered. */
  price: string | undefined;
  error: string | undefined;
  onChange: (price: string | undefined) => void;
}

function DurationPrice({ minutes, price, error, onChange }: DurationPriceProps) {
  return (
    <div className="grid gap-2 sm:grid-cols-[8rem_10rem_1fr] sm:items-end">
      <label className="flex h-9 items-center gap-2 text-sm">
        <input
          type="checkbox"
          checked={price !== undefined}
          onChange={(event) => onChange(event.target.checked ? "" : undefined)}
        />
        {minutes} minutes
      </label>
      {price !== undefined && (
        <>
          <InputField
            label={`Price for ${minutes} min`}
            inputMode="decimal"
            placeholder="20.00"
            value={price}
            error={error}
            onChange={(event) => onChange(event.target.value)}
          />
          <StudentPrice price={price} minutes={minutes} />
        </>
      )}
    </div>
  );
}

/** Asks the backend, which is the only place that calculates the markup. */
function StudentPrice({ price, minutes }: { price: string; minutes: number }) {
  const [settled, setSettled] = useState(price);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(price), 300);
    return () => clearTimeout(timer);
  }, [price]);
  const minor = parsePrice(settled);
  const { data } = useQuery({
    queryKey: ["quote", minor],
    queryFn: () => api.quote(minor!),
    enabled: basePriceSchema.safeParse(minor).success,
  });
  return (
    <p className="flex h-9 items-center text-sm text-muted-foreground">
      {data && settled === price && (
        <>
          {minor === 0
            ? minutes <= MAX_TRIAL_MINUTES && "Free trial"
            : `Students pay ${formatMoney(data.studentPriceMinor, data.currency)}`}
        </>
      )}
    </p>
  );
}
