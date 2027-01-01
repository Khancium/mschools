import type { Metadata } from "next";
import Link from "next/link";
import { PublicNavigation } from "@/components/navigation";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = { title: "Page not found | mschools" };

export default function NotFoundPage() {
  return (
    <>
      <PublicNavigation />
      <main className="mx-auto grid max-w-md justify-items-start gap-4 p-6">
        <h1 className="text-2xl font-semibold">Page not found</h1>
        <p className="text-muted-foreground">
          The address is wrong, or the page is no longer available.
        </p>
        <Link href="/tutors" className={buttonVariants({ variant: "outline" })}>
          Find a tutor
        </Link>
      </main>
    </>
  );
}
