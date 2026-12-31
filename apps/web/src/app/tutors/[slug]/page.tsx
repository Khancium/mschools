import type { PublicService } from "@mschools/types";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Avatar } from "@/components/avatar";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Facts } from "@/components/ui/table";
import { languageLevelLabel, priceLabel, qualificationTypeLabel } from "@/lib/labels";
import { getPublicTutor } from "@/lib/public-api";

interface Props {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const tutor = await getPublicTutor((await params).slug);
  if (!tutor) return { title: "Tutor not found | mschools" };
  return {
    title: `${tutor.fullName} | mschools`,
    ...(tutor.headline && { description: tutor.headline }),
  };
}

export default async function TutorPage({ params }: Props) {
  const tutor = await getPublicTutor((await params).slug);
  if (!tutor) notFound();

  const country =
    tutor.countryCode && new Intl.DisplayNames("en", { type: "region" }).of(tutor.countryCode);
  const location = [tutor.city, country].filter(Boolean).join(", ");
  return (
    <>
      <Link href="/tutors" className="text-sm underline">
        All tutors
      </Link>
      <div className="flex flex-wrap items-center gap-4">
        <Avatar url={tutor.avatarUrl} name={tutor.fullName} />
        <div className="grid gap-1">
          <h1 className="text-2xl font-semibold">{tutor.fullName}</h1>
          {tutor.headline && <p>{tutor.headline}</p>}
          {location && <p className="text-sm text-muted-foreground">{location}</p>}
        </div>
      </div>

      <Card title="Services">
        {tutor.services.length === 0 && (
          <p className="text-sm text-muted-foreground">No services are offered at the moment.</p>
        )}
        <ul className="grid gap-6">
          {tutor.services.map((service) => (
            <Service key={service.id} slug={tutor.slug} service={service} />
          ))}
        </ul>
      </Card>

      {tutor.biography && (
        <Card title="About">
          <p className="text-sm whitespace-pre-line">{tutor.biography}</p>
        </Card>
      )}
      <Card title="Teaching">
        <Facts
          items={[
            [
              "Teaches",
              tutor.languagesTaught
                .map(({ name, dialects }) =>
                  dialects.length > 0 ? `${name} (${dialects.join(", ")})` : name,
                )
                .join("\n"),
            ],
            [
              "Speaks",
              tutor.languagesSpoken
                .map(({ name, level }) => (level ? `${name}, ${languageLevelLabel[level]}` : name))
                .join("\n"),
            ],
            ["Specializations", tutor.specializations.join(", ")],
            ["Years of experience", tutor.experienceYears?.toString()],
            ["Methodology", tutor.methodology],
          ]}
        />
      </Card>
      {tutor.qualifications.length > 0 && (
        <Card title="Education and qualifications">
          <ul className="grid gap-3 text-sm">
            {tutor.qualifications.map((item, index) => (
              <li key={index}>
                <strong>{item.title}</strong>, {item.institution}
                <div className="text-muted-foreground">
                  {qualificationTypeLabel[item.type]}
                  {item.completedOn && `, ${item.completedOn.slice(0, 4)}`}
                </div>
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

function Service({ slug, service }: { slug: string; service: PublicService }) {
  return (
    <li className="grid gap-2 text-sm">
      <div>
        <h3 className="text-base font-semibold">{service.title}</h3>
        <p className="text-muted-foreground">{service.category}</p>
      </div>
      <p className="whitespace-pre-line">{service.description}</p>
      {service.introduction && <p className="whitespace-pre-line">{service.introduction}</p>}
      <ul className="flex flex-wrap gap-2">
        {service.durations.map(({ id, durationMinutes, studentPriceMinor }) => (
          <li key={id}>
            <Link
              href={`/tutors/${slug}/book?lesson=${id}`}
              className={buttonVariants({ variant: "outline", className: "gap-1" })}
            >
              Book {durationMinutes} minutes:{" "}
              <strong>{priceLabel(studentPriceMinor, service.currency)}</strong>
            </Link>
          </li>
        ))}
      </ul>
    </li>
  );
}
