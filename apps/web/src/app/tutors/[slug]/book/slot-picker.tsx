"use client";

import { useInfiniteQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextAreaField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { useAccount } from "@/lib/account";
import { api, errorMessage } from "@/lib/api";
import { formatDateTime, formatDay, formatTime, useTimeZone } from "@/lib/time";

const DAY = 86_400_000;
const PAGE_DAYS = 28;
/** Tutors accept bookings at most a year ahead. */
const MAX_PAGES = Math.ceil(365 / PAGE_DAYS);

export function SlotPicker({ lessonId, priceMinor }: { lessonId: string; priceMinor: number }) {
  const [now] = useState(() => Date.now());
  const [slot, setSlot] = useState<string | null>(null);
  const timeZone = useTimeZone();
  const queryClient = useQueryClient();
  const queryKey = ["slots", lessonId];
  const slots = useInfiniteQuery({
    queryKey,
    queryFn: ({ pageParam }) =>
      api.slots({
        durationId: lessonId,
        from: new Date(now + pageParam * PAGE_DAYS * DAY).toISOString(),
        to: new Date(now + (pageParam + 1) * PAGE_DAYS * DAY).toISOString(),
      }),
    initialPageParam: 0,
    getNextPageParam: (_last, pages) => (pages.length < MAX_PAGES ? pages.length : undefined),
  });

  if (slots.error) return <Message tone="error">{errorMessage(slots.error)}</Message>;
  if (!slots.data || !timeZone) return <Loading />;

  const days = new Map<string, string[]>();
  for (const start of slots.data.pages.flat()) {
    const day = formatDay(start, timeZone);
    days.set(day, [...(days.get(day) ?? []), start]);
  }
  return (
    <>
      <Card title="Choose a time" description={`Times are shown in ${timeZone}.`}>
        {days.size === 0 && (
          <p className="text-sm">
            No free times in the next {slots.data.pages.length * PAGE_DAYS} days.
          </p>
        )}
        {[...days].map(([day, starts]) => (
          <section key={day} aria-label={day} className="grid gap-2">
            <h3 className="text-sm font-medium">{day}</h3>
            <div className="flex flex-wrap gap-2">
              {starts.map((start) => (
                <Button
                  key={start}
                  variant={start === slot ? "default" : "outline"}
                  aria-pressed={start === slot}
                  onClick={() => setSlot(start)}
                >
                  {formatTime(start, timeZone)}
                </Button>
              ))}
            </div>
          </section>
        ))}
        {slots.hasNextPage && (
          <Button
            variant="ghost"
            className="justify-self-start"
            disabled={slots.isFetchingNextPage}
            onClick={() => void slots.fetchNextPage()}
          >
            Show later dates
          </Button>
        )}
      </Card>
      {slot && (
        <Confirm
          lessonId={lessonId}
          priceMinor={priceMinor}
          slot={slot}
          timeZone={timeZone}
          onUnavailable={() => {
            setSlot(null);
            void queryClient.invalidateQueries({ queryKey });
          }}
        />
      )}
    </>
  );
}

interface ConfirmProps {
  lessonId: string;
  priceMinor: number;
  slot: string;
  timeZone: string;
  onUnavailable: () => void;
}

function Confirm({ lessonId, priceMinor, slot, timeZone, onUnavailable }: ConfirmProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: account } = useAccount();
  const [note, setNote] = useState("");
  const book = useMutation({
    mutationFn: () =>
      api.book({
        serviceDurationId: lessonId,
        startsAt: slot,
        note: note.trim() || null,
        expectedPriceMinor: priceMinor,
      }),
    onSuccess: (booking) => {
      queryClient.setQueryData(["booking", booking.id], booking);
      for (const key of ["bookings", "overview", "slots"]) {
        void queryClient.invalidateQueries({ queryKey: [key] });
      }
      router.push(`/bookings/${booking.id}`);
    },
  });

  if (account?.state !== "ready") {
    return (
      <Card title="Sign in to book" description={formatDateTime(slot, timeZone)}>
        <div className="flex gap-3">
          <Link href="/login" className={buttonVariants()}>
            Sign in
          </Link>
          <Link href="/register" className={buttonVariants({ variant: "outline" })}>
            Create account
          </Link>
        </div>
      </Card>
    );
  }
  return (
    <Card title={formatDateTime(slot, timeZone)} description="The lesson is confirmed at once.">
      <TextAreaField
        label="Message to the tutor (optional)"
        rows={3}
        maxLength={1000}
        value={note}
        onChange={(event) => setNote(event.target.value)}
      />
      {book.error && (
        <>
          <Message tone="error">{errorMessage(book.error)}</Message>
          <Button
            variant="outline"
            className="justify-self-start"
            onClick={() => {
              router.refresh();
              onUnavailable();
            }}
          >
            Choose another time
          </Button>
        </>
      )}
      <Button
        className="justify-self-start"
        disabled={book.isPending || book.isSuccess}
        onClick={() => book.mutate()}
      >
        Confirm booking
      </Button>
    </Card>
  );
}
