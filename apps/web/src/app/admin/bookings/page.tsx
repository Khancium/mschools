"use client";

import { BOOKING_STATUSES, type BookingStatus } from "@mschools/constants";
import type { AdminBookingListQuery } from "@mschools/validation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { AccountArea } from "@/components/account-area";
import { BookingTable } from "@/components/booking-table";
import { Button } from "@/components/ui/button";
import { InputField, SelectField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { bookingStatusLabel } from "@/lib/labels";

export default function AdminBookingsPage() {
  return (
    <AccountArea title="Bookings" permission="report.view">
      {() => <AllBookings />}
    </AccountArea>
  );
}

function AllBookings() {
  const [query, setQuery] = useState<Partial<AdminBookingListQuery>>({ page: 1 });
  const { data, error } = useQuery({
    queryKey: ["bookings", "all", query],
    queryFn: () => api.admin.bookings(query),
    placeholderData: keepPreviousData,
  });
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const text = (name: string) => String(values.get(name) ?? "").trim() || undefined;
    setQuery({
      page: 1,
      search: text("search"),
      status: text("status") as BookingStatus | undefined,
    });
  };
  return (
    <>
      <form onSubmit={search} className="grid items-end gap-4 sm:grid-cols-[1fr_auto_auto]">
        <InputField label="Name, email or booking number" name="search" type="search" />
        <SelectField label="Status" name="status">
          <option value="">Any</option>
          {BOOKING_STATUSES.map((status) => (
            <option key={status} value={status}>
              {bookingStatusLabel[status]}
            </option>
          ))}
        </SelectField>
        <Button type="submit">Search</Button>
      </form>
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      {!data && !error && <Loading />}
      {data && (
        <BookingTable
          page={data}
          empty="No bookings match."
          onPage={(page) => setQuery({ ...query, page })}
        />
      )}
    </>
  );
}
