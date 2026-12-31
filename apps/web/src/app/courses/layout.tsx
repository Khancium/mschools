import type { ReactNode } from "react";
import { PublicNavigation } from "@/components/navigation";

export default function CoursesLayout({ children }: { children: ReactNode }) {
  return (
    <>
      <PublicNavigation />
      <main className="mx-auto grid w-full max-w-4xl gap-6 p-6">{children}</main>
    </>
  );
}
