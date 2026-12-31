import { HELP_TOPICS } from "@mschools/constants";
import type { Metadata } from "next";
import { PublicNavigation } from "@/components/navigation";
import { Assistant } from "./assistant";

export const metadata: Metadata = {
  title: "Help | mschools",
  description: "How to find a tutor, book lessons, follow courses and teach on mschools",
};

export default function HelpPage() {
  return (
    <>
      <PublicNavigation />
      <main className="mx-auto grid w-full max-w-4xl gap-6 p-6">
        <h1 className="text-2xl font-semibold">Help</h1>
        <Assistant />
        <div className="divide-y rounded-xl border">
          {HELP_TOPICS.map(({ title, text }) => (
            <details key={title} className="p-4">
              <summary className="cursor-pointer font-medium">{title}</summary>
              <p className="pt-2 text-sm">{text}</p>
            </details>
          ))}
        </div>
      </main>
    </>
  );
}
