import Link from "next/link";
import type { ReactNode } from "react";

/** Centered layout for the pages shown before sign-in. */
export function AuthPage({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className="mx-auto grid min-h-screen w-full max-w-md content-center gap-6 p-6">
      <Link href="/" className="text-sm font-semibold">
        mschools
      </Link>
      <h1 className="text-2xl font-semibold">{title}</h1>
      {children}
    </main>
  );
}
