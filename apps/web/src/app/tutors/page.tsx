import type { Metadata } from "next";
import { TutorSearch } from "./tutor-search";

export const metadata: Metadata = {
  title: "Find a tutor | mschools",
  description: "Compare language tutors, their experience and their prices",
};

export default function TutorsPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Find a tutor</h1>
      <TutorSearch />
    </>
  );
}
