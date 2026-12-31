"use client";

import type { ApiPage, BookingSummary } from "@mschools/types";
import Link from "next/link";
import { Pager } from "@/components/pager";
import { Loading } from "@/components/ui/message";
import { Table } from "@/components/ui/table";
import { bookingStatusLabel } from "@/lib/labels";
import { formatDateTime, useTimeZone } from "@/lib/time";

interface BookingTableProps {
  page: ApiPage<BookingSummary>;
  empty: string;
  onPage: (page: number) => void;
}

export function BookingTable({ page, empty, onPage }: BookingTableProps) {
  const timeZone = useTimeZone();
  if (!timeZone) return <Loading />;
  return (
    <>
      <Table
        headings={["Time", "Lesson", "Student", "Tutor", "Status"]}
        empty={page.data.length === 0 && empty}
      >
        {page.data.map((booking) => (
          <tr key={booking.id}>
            <td>
              <Link href={`/bookings/${booking.id}`} className="underline">
                {formatDateTime(booking.startsAt, timeZone)}
              </Link>
            </td>
            <td>
              {booking.serviceTitle}, {booking.durationMinutes} min
            </td>
            <td>{booking.studentName}</td>
            <td>{booking.tutorName}</td>
            <td>{bookingStatusLabel[booking.status]}</td>
          </tr>
        ))}
      </Table>
      <p className="text-sm text-muted-foreground">Times are shown in {timeZone}.</p>
      <Pager meta={page.meta} onPage={onPage} />
    </>
  );
}
