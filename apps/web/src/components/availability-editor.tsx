"use client";

import { SLOT_STEP_MINUTES } from "@mschools/constants";
import type { TutorAvailability } from "@mschools/types";
import {
  type AvailabilityExceptionInput,
  availabilityExceptionSchema,
  type AvailabilityInput,
  availabilitySchema,
  type AvailabilityWindow,
} from "@mschools/validation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputField, SelectField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { timeZoneOptions } from "@/lib/options";
import { problemsOf } from "@/lib/problems";
import { clockTime, formatDateTime } from "@/lib/time";

const WEEKDAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const TIMES = Array.from({ length: 1440 / SLOT_STEP_MINUTES + 1 }, (_, i) => i * SLOT_STEP_MINUTES);

const availabilityKey = (tutorId: string) => ["availability", tutorId];

function useAvailabilityChange<T>(
  tutorId: string,
  change: (input: T) => Promise<TutorAvailability>,
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (saved) => queryClient.setQueryData(availabilityKey(tutorId), saved),
  });
}

export function AvailabilityEditor({ tutorId }: { tutorId: string }) {
  const { data, error } = useQuery({
    queryKey: availabilityKey(tutorId),
    queryFn: () => api.availability(tutorId),
    refetchOnWindowFocus: false,
  });
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!data) return <Loading />;
  return (
    <>
      <WeeklyTimes key={tutorId} tutorId={tutorId} availability={data} />
      <PlannedChanges tutorId={tutorId} availability={data} />
    </>
  );
}

interface TimeFieldProps {
  label: string;
  value: number;
  /** Ends run up to 24:00, starts only to 23:30. */
  isEnd?: boolean;
  error?: string | undefined;
  onChange: (minute: number) => void;
}

function TimeField({ label, value, isEnd = false, error, onChange }: TimeFieldProps) {
  return (
    <SelectField
      label={label}
      value={value}
      error={error}
      onChange={(event) => onChange(Number(event.target.value))}
    >
      {(isEnd ? TIMES.slice(1) : TIMES.slice(0, -1)).map((minute) => (
        <option key={minute} value={minute}>
          {clockTime(minute)}
        </option>
      ))}
    </SelectField>
  );
}

interface SectionProps {
  tutorId: string;
  availability: TutorAvailability;
}

function WeeklyTimes({ tutorId, availability }: SectionProps) {
  const [draft, setDraft] = useState<AvailabilityInput>(() => ({
    timeZone: availability.timeZone,
    bufferMinutes: availability.bufferMinutes,
    minNoticeMinutes: availability.minNoticeMinutes,
    maxAdvanceDays: availability.maxAdvanceDays,
    weekly: availability.weekly,
  }));
  const [checked, setChecked] = useState(false);
  const save = useAvailabilityChange(tutorId, (input: AvailabilityInput) =>
    api.saveAvailability(tutorId, input),
  );
  const result = availabilitySchema.safeParse(draft);
  const problems = checked ? problemsOf(result.error) : {};
  const set = (changes: Partial<AvailabilityInput>) => {
    save.reset();
    setDraft((current) => ({ ...current, ...changes }));
  };
  const setWindow = (index: number, changes: Partial<AvailabilityWindow>) =>
    set({ weekly: draft.weekly.map((item, i) => (i === index ? { ...item, ...changes } : item)) });

  return (
    <Card
      title="Weekly times"
      description="Students can book lessons within these times. Leave a gap for a break. Lessons that are already booked do not change."
    >
      <SelectField
        label="Time zone of these times"
        value={draft.timeZone}
        error={problems.timeZone}
        onChange={(event) => set({ timeZone: event.target.value })}
      >
        {timeZoneOptions(draft.timeZone).map((zone) => (
          <option key={zone}>{zone}</option>
        ))}
      </SelectField>
      <div className="divide-y">
        {WEEKDAYS.map((name, position) => {
          const weekday = position + 1;
          return (
            <fieldset key={name} className="grid gap-3 py-4">
              <legend className="float-left text-sm font-medium">{name}</legend>
              {draft.weekly.map(
                (window, index) =>
                  window.weekday === weekday && (
                    <div key={index} className="flex flex-wrap items-end gap-3">
                      <TimeField
                        label="From"
                        value={window.startMinute}
                        onChange={(startMinute) => setWindow(index, { startMinute })}
                      />
                      <TimeField
                        label="To"
                        isEnd
                        value={window.endMinute}
                        error={problems[`weekly.${index}.endMinute`]}
                        onChange={(endMinute) => setWindow(index, { endMinute })}
                      />
                      <Button
                        variant="ghost"
                        onClick={() => set({ weekly: draft.weekly.filter((_, i) => i !== index) })}
                      >
                        Remove
                      </Button>
                    </div>
                  ),
              )}
              <Button
                variant="outline"
                className="justify-self-start"
                aria-label={`Add times on ${name}`}
                onClick={() =>
                  set({ weekly: [...draft.weekly, { weekday, startMinute: 540, endMinute: 1020 }] })
                }
              >
                Add times
              </Button>
            </fieldset>
          );
        })}
      </div>
      {problems.weekly && <Message tone="error">{problems.weekly}</Message>}
      <div className="grid gap-4 sm:grid-cols-3">
        <InputField
          label="Break after each lesson (minutes)"
          type="number"
          min={0}
          max={240}
          value={draft.bufferMinutes}
          error={problems.bufferMinutes}
          onChange={(event) => set({ bufferMinutes: Number(event.target.value) })}
        />
        <InputField
          label="Shortest notice (hours)"
          type="number"
          min={0}
          max={720}
          value={draft.minNoticeMinutes / 60}
          error={problems.minNoticeMinutes}
          onChange={(event) =>
            set({ minNoticeMinutes: Math.round(Number(event.target.value) * 60) })
          }
        />
        <InputField
          label="Bookable ahead (days)"
          type="number"
          min={1}
          max={365}
          value={draft.maxAdvanceDays}
          error={problems.maxAdvanceDays}
          onChange={(event) => set({ maxAdvanceDays: Number(event.target.value) })}
        />
      </div>
      {save.error && <Message tone="error">{errorMessage(save.error)}</Message>}
      {save.isSuccess && <Message tone="success">Availability saved.</Message>}
      <Button
        className="justify-self-start"
        disabled={save.isPending}
        onClick={() => {
          setChecked(true);
          if (result.success) save.mutate(result.data);
        }}
      >
        Save availability
      </Button>
    </Card>
  );
}

const emptyChange = {
  type: "UNAVAILABLE" as AvailabilityExceptionInput["type"],
  start: { date: "", minute: 0 },
  end: { date: "", minute: 1440 },
  reason: "",
};

function PlannedChanges({ tutorId, availability }: SectionProps) {
  const { exceptions, timeZone } = availability;
  const [draft, setDraft] = useState(emptyChange);
  const [checked, setChecked] = useState(false);
  const add = useAvailabilityChange(tutorId, (input: AvailabilityExceptionInput) =>
    api.addException(tutorId, input),
  );
  const remove = useAvailabilityChange(tutorId, (id: string) => api.removeException(tutorId, id));
  const result = availabilityExceptionSchema.safeParse({
    ...draft,
    reason: draft.reason.trim() || null,
  });
  const problems = checked ? problemsOf(result.error) : {};
  const error = add.error ?? remove.error;

  return (
    <Card
      title="Days off and extra times"
      description={`One-time changes to the weekly times, in the saved time zone ${timeZone}. Lessons that are already booked are not cancelled.`}
    >
      {exceptions.length > 0 && (
        <ul className="divide-y rounded-md border text-sm">
          {exceptions.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center gap-3 px-3 py-2">
              <span className="min-w-0 flex-1">
                <strong>{item.type === "UNAVAILABLE" ? "Off" : "Extra times"}</strong>:{" "}
                {formatDateTime(item.startsAt, timeZone)} to {formatDateTime(item.endsAt, timeZone)}
                {item.reason && <span className="text-muted-foreground"> ({item.reason})</span>}
              </span>
              <Button
                variant="ghost"
                disabled={remove.isPending}
                onClick={() => remove.mutate(item.id)}
              >
                Remove
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Change"
          value={draft.type}
          onChange={(event) =>
            setDraft({ ...draft, type: event.target.value as typeof draft.type })
          }
        >
          <option value="UNAVAILABLE">Time off</option>
          <option value="AVAILABLE">Extra times</option>
        </SelectField>
        <InputField
          label="Reason (optional, only you and administrators see it)"
          maxLength={200}
          value={draft.reason}
          onChange={(event) => setDraft({ ...draft, reason: event.target.value })}
        />
        <InputField
          label="First day"
          type="date"
          value={draft.start.date}
          error={problems["start.date"]}
          onChange={(event) => {
            const date = event.target.value;
            // Most changes concern one day, so the last day follows until it is set.
            const follows = !draft.end.date || draft.end.date === draft.start.date;
            setDraft({
              ...draft,
              start: { ...draft.start, date },
              end: follows ? { ...draft.end, date } : draft.end,
            });
          }}
        />
        <TimeField
          label="Start time"
          value={draft.start.minute}
          onChange={(minute) => setDraft({ ...draft, start: { ...draft.start, minute } })}
        />
        <InputField
          label="Last day"
          type="date"
          value={draft.end.date}
          error={problems["end.date"] ?? problems.end}
          onChange={(event) =>
            setDraft({ ...draft, end: { ...draft.end, date: event.target.value } })
          }
        />
        <TimeField
          label="End time"
          isEnd
          value={draft.end.minute}
          onChange={(minute) => setDraft({ ...draft, end: { ...draft.end, minute } })}
        />
      </div>
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      <Button
        className="justify-self-start"
        disabled={add.isPending}
        onClick={() => {
          setChecked(true);
          if (!result.success) return;
          add.mutate(result.data, {
            onSuccess: () => {
              setChecked(false);
              setDraft(emptyChange);
            },
          });
        }}
      >
        Add change
      </Button>
    </Card>
  );
}
