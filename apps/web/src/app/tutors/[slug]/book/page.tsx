import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { priceLabel } from "@/lib/labels";
import { getPublicTutor } from "@/lib/public-api";
import { SlotPicker } from "./slot-picker";

export const metadata: Metadata = { title: "Book a lesson | mschools" };

interface Props {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ lesson?: string | string[] }>;
}

export default async function BookPage({ params, searchParams }: Props) {
  const [{ slug }, { lesson }] = await Promise.all([params, searchParams]);
  const tutor = await getPublicTutor(slug);
  const service = tutor?.services.find(({ durations }) =>
    durations.some(({ id }) => id === lesson),
  );
  const duration = service?.durations.find(({ id }) => id === lesson);
  if (!tutor || !service || !duration) notFound();
  return (
    <>
      <Link href={`/tutors/${slug}`} className="text-sm underline">
        Back to {tutor.fullName}
      </Link>
      <div className="grid gap-1">
        <h1 className="text-2xl font-semibold">Book a lesson</h1>
        <p>
          {service.title} with {tutor.fullName}, {duration.durationMinutes} minutes,{" "}
          <strong>{priceLabel(duration.studentPriceMinor, service.currency)}</strong>
        </p>
      </div>
      <SlotPicker lessonId={duration.id} priceMinor={duration.studentPriceMinor} />
    </>
  );
}
