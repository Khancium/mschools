import type { TutorCard } from "@mschools/types";
import { formatMoney } from "@mschools/validation";
import Link from "next/link";
import { Avatar } from "@/components/avatar";

export function TutorResult({ tutor, reason }: { tutor: TutorCard; reason?: string }) {
  return (
    <li className="flex flex-wrap items-start gap-4 rounded-xl border bg-card p-6">
      <Avatar url={tutor.avatarUrl} name={tutor.fullName} />
      <div className="grid min-w-0 flex-1 gap-1 text-sm">
        <Link href={`/tutors/${tutor.slug}`} className="text-lg font-semibold underline">
          {tutor.fullName}
        </Link>
        {reason && <p className="font-medium">{reason}</p>}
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
