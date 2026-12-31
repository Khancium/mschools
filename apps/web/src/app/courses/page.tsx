import type { Metadata } from "next";
import { CourseSearch } from "./course-search";

export const metadata: Metadata = {
  title: "Courses | mschools",
  description: "Language courses with lessons that you follow at your own pace",
};

export default function CoursesPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold">Courses</h1>
      <CourseSearch />
    </>
  );
}
