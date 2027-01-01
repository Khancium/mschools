import { MIN_TUTOR_AGE } from "@mschools/constants";
import type { Metadata } from "next";
import Link from "next/link";
import { PublicNavigation } from "@/components/navigation";
import { buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

export const metadata: Metadata = {
  title: "Become a tutor | mschools",
  description: "How to apply as a tutor, and what you need",
};

const steps = [
  "Create an account and open Become a tutor.",
  "Fill in the application. You can save a draft and finish it later.",
  "Upload your CV. You can add certificates and other documents.",
  "An administrator reviews the application and may ask for more information.",
  "After the approval, complete your tutor profile, add services and set your times.",
];

const needs = [
  `You are at least ${MIN_TUTOR_AGE} years old.`,
  "You have a CV as a file.",
  "You can describe your teaching experience, methods and qualifications.",
];

export default function BecomeTutorPage() {
  return (
    <>
      <PublicNavigation />
      <main className="mx-auto grid w-full max-w-4xl gap-6 p-6">
        <h1 className="text-2xl font-semibold">Become a tutor</h1>
        <Card title="How it works">
          <ol className="grid list-decimal gap-2 pl-5">
            {steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
        </Card>
        <Card title="What you need">
          <ul className="grid list-disc gap-2 pl-5">
            {needs.map((need) => (
              <li key={need}>{need}</li>
            ))}
          </ul>
        </Card>
        <Card title="Your prices, times and documents">
          <p>
            You choose your own prices and the times when students can book. The price that students
            see also includes the platform fee. Only administrators can open your documents.
          </p>
        </Card>
        <Link href="/apply" className={buttonVariants({ className: "justify-self-start" })}>
          Start an application
        </Link>
      </main>
    </>
  );
}
