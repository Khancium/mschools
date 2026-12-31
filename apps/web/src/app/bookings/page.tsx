"use client";

import type { BookingListQuery } from "@mschools/validation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { AccountArea } from "@/components/account-area";
import { BookingTable } from "@/components/booking-table";
import { Button, buttonVariants } from "@/components/ui/button";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";

export default function BookingsPage() {
  return (
    <AccountArea title="Lessons" permission="booking.manage">
      {(account) => <Lessons isTutor={account.roles.includes("TUTOR")} />}
    </AccountArea>
  );
}

function Lessons({ isTutor }: { isTutor: boolean }) {
  const [query, setQuery] = useState<Partial<BookingListQuery>>({
    role: isTutor ? "tutor" : "student",
    period: "upcoming",
    page: 1,
  });
  const { data, error } = useQuery({
    queryKey: ["bookings", query],
    queryFn: () => api.bookings(query),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <div className="flex flex-wrap gap-x-6 gap-y-3">
        {isTutor && (
          <Choice
            label="Role"
            value={query.role}
            options={[
              ["tutor", "I teach"],
              ["student", "I learn"],
            ]}
            onChange={(role) => setQuery({ ...query, role, page: 1 })}
          />
        )}
        <Choice
          label="Period"
          value={query.period}
          options={[
            ["upcoming", "Upcoming"],
            ["past", "Past and cancelled"],
          ]}
          onChange={(period) => setQuery({ ...query, period, page: 1 })}
        />
      </div>
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      {!data && !error && <Loading />}
      {data && (
        <BookingTable
          page={data}
          empty="No lessons here."
          onPage={(page) => setQuery({ ...query, page })}
        />
      )}
      {query.role === "student" && (
        <Link href="/tutors" className={buttonVariants({ className: "justify-self-start" })}>
          Book a lesson
        </Link>
      )}
    </>
  );
}

interface ChoiceProps<T extends string> {
  label: string;
  value: T | undefined;
  options: [value: T, label: string][];
  onChange: (value: T) => void;
}

function Choice<T extends string>({ label, value, options, onChange }: ChoiceProps<T>) {
  return (
    <div role="group" aria-label={label} className="flex gap-2">
      {options.map(([option, text]) => (
        <Button
          key={option}
          variant={option === value ? "default" : "outline"}
          aria-pressed={option === value}
          onClick={() => onChange(option)}
        >
          {text}
        </Button>
      ))}
    </div>
  );
}
