import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export default function HomePage() {
  return (
    <main className="flex min-h-screen flex-col items-center justify-center gap-6 p-6 text-center">
      <div className="grid gap-2">
        <h1 className="text-3xl font-semibold">mschools</h1>
        <p className="text-muted-foreground">Online tutoring and learning.</p>
      </div>
      <div className="flex flex-wrap justify-center gap-3">
        <Link href="/tutors" className={buttonVariants()}>
          Find a tutor
        </Link>
        <Link href="/courses" className={buttonVariants({ variant: "outline" })}>
          Browse courses
        </Link>
        <Link href="/become-a-tutor" className={buttonVariants({ variant: "outline" })}>
          Become a tutor
        </Link>
        <Link href="/register" className={buttonVariants({ variant: "outline" })}>
          Create account
        </Link>
        <Link href="/login" className={buttonVariants({ variant: "outline" })}>
          Sign in
        </Link>
      </div>
    </main>
  );
}
