"use client";

import {
  ADMIN_CANCELLATION_REASONS,
  BOOKING_CANCELLATION_REASONS,
  type BookingCancellationReason,
} from "@mschools/constants";
import type { Booking } from "@mschools/types";
import { formatMoney } from "@mschools/validation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AccountArea } from "@/components/account-area";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SelectField, TextAreaField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { Facts } from "@/components/ui/table";
import { api, errorMessage } from "@/lib/api";
import {
  bookingPartyLabel,
  bookingStatusLabel,
  cancellationReasonLabel,
  priceLabel,
} from "@/lib/labels";
import { formatDateTime, formatTime, useTimeZone } from "@/lib/time";

export default function BookingPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <AccountArea title="Lesson" permission="booking.manage">
      {() => <Details id={id} />}
    </AccountArea>
  );
}

function Details({ id }: { id: string }) {
  const timeZone = useTimeZone();
  const { data, error } = useQuery({ queryKey: ["booking", id], queryFn: () => api.booking(id) });
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!data || !timeZone) return <Loading />;
  const isAdmin = data.viewer === "ADMIN";
  const time = (instant: string) => formatDateTime(instant, timeZone);
  return (
    <>
      <Link href={isAdmin ? "/admin/bookings" : "/bookings"} className="text-sm underline">
        {isAdmin ? "All bookings" : "All lessons"}
      </Link>
      <Card
        title={`${data.serviceTitle}: ${bookingStatusLabel[data.status]}`}
        description={`Booking ${data.bookingNumber}`}
      >
        <Facts
          items={[
            [
              "Time",
              `${time(data.startsAt)} to ${formatTime(data.endsAt, timeZone)} (${timeZone})`,
            ],
            ["Length", `${data.durationMinutes} minutes`],
            ["Student", data.studentName],
            [
              "Tutor",
              <Link key="tutor" href={`/tutors/${data.tutorSlug}`} className="underline">
                {data.tutorName}
              </Link>,
            ],
            ["Price for the student", priceLabel(data.studentPriceMinor, data.currency)],
            ...(data.basePriceMinor
              ? [["For the tutor", formatMoney(data.basePriceMinor, data.currency)] as const]
              : []),
            ["Message from the student", data.studentNote],
            ...(data.cancellationReason
              ? [
                  ["Reason", cancellationReasonLabel[data.cancellationReason]] as const,
                  ["Explanation", data.cancellationNote] as const,
                ]
              : []),
            ...(data.noShowParty
              ? [["Did not attend", bookingPartyLabel[data.noShowParty]] as const]
              : []),
          ]}
        />
        <p className="text-sm text-muted-foreground">
          This is a reservation of time. No payment has been taken.
        </p>
      </Card>
      <Report booking={data} />
      <Cancel booking={data} time={time} />
      <Card title="History">
        <ol className="grid gap-2 text-sm">
          {data.events.map((event) => (
            <li key={event.id}>
              {bookingStatusLabel[event.toStatus]}
              <span className="text-muted-foreground">
                {" "}
                by {event.actorName ?? "the system"}, {time(event.createdAt)}
              </span>
            </li>
          ))}
        </ol>
      </Card>
    </>
  );
}

function useBookingChange<T>(id: string, change: (input: T) => Promise<Booking>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (booking) => {
      queryClient.setQueryData(["booking", id], booking);
      for (const key of ["bookings", "overview", "slots"]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
    },
  });
}

function Report({ booking }: { booking: Booking }) {
  const { id, actions, viewer } = booking;
  const complete = useBookingChange(id, () => api.completeBooking(id));
  const noShow = useBookingChange(id, (party: "STUDENT" | "TUTOR") => api.reportNoShow(id, party));
  const isPending = complete.isPending || noShow.isPending;
  const error = complete.error ?? noShow.error;
  if (!actions.complete && !actions.reportNoShow) return null;
  return (
    <Card title="How did it go?" description="This cannot be changed later.">
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      <div className="flex flex-wrap gap-3">
        {actions.complete && (
          <Button disabled={isPending} onClick={() => complete.mutate(undefined)}>
            Mark as completed
          </Button>
        )}
        {actions.reportNoShow && (
          <Button variant="outline" disabled={isPending} onClick={() => noShow.mutate("STUDENT")}>
            Student did not attend
          </Button>
        )}
        {actions.reportNoShow && viewer === "ADMIN" && (
          <Button variant="outline" disabled={isPending} onClick={() => noShow.mutate("TUTOR")}>
            Tutor did not attend
          </Button>
        )}
      </div>
    </Card>
  );
}

function Cancel({ booking, time }: { booking: Booking; time: (instant: string) => string }) {
  const { id, status, actions, viewer, cancelUntil } = booking;
  const [reason, setReason] = useState<BookingCancellationReason>("SCHEDULE_CONFLICT");
  const [note, setNote] = useState("");
  const cancel = useBookingChange(id, () =>
    api.cancelBooking(id, { reason, note: note.trim() || null }),
  );
  if (status !== "CONFIRMED") return null;
  if (!actions.cancel) {
    return (
      <p className="text-sm text-muted-foreground">
        This lesson could be cancelled until {time(cancelUntil)}.
      </p>
    );
  }
  const reasons = BOOKING_CANCELLATION_REASONS.filter(
    (item) => viewer === "ADMIN" || !ADMIN_CANCELLATION_REASONS.includes(item),
  );
  return (
    <Card
      title="Cancel this lesson"
      description={
        viewer === "ADMIN"
          ? "Administrators can cancel at any time."
          : `Possible until ${time(cancelUntil)}.`
      }
    >
      <SelectField
        label="Reason"
        value={reason}
        onChange={(event) => setReason(event.target.value as BookingCancellationReason)}
      >
        {reasons.map((item) => (
          <option key={item} value={item}>
            {cancellationReasonLabel[item]}
          </option>
        ))}
      </SelectField>
      <TextAreaField
        label="Explanation (optional, the student and the tutor can read it)"
        rows={3}
        maxLength={500}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      {cancel.error && <Message tone="error">{errorMessage(cancel.error)}</Message>}
      <Button
        variant="destructive"
        className="justify-self-start"
        disabled={cancel.isPending}
        onClick={() => {
          if (window.confirm("Cancel this lesson?")) cancel.mutate(undefined);
        }}
      >
        Cancel lesson
      </Button>
    </Card>
  );
}
