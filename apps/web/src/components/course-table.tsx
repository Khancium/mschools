import type { CourseSummary } from "@mschools/types";
import Link from "next/link";
import { Table } from "@/components/ui/table";
import { courseStatusLabel } from "@/lib/labels";

export function CourseTable({ courses, empty }: { courses: CourseSummary[]; empty: string }) {
  return (
    <Table
      headings={["Title", "Tutor", "Lessons", "Students", "Status"]}
      empty={courses.length === 0 && empty}
    >
      {courses.map((course) => (
        <tr key={course.id}>
          <td>
            <Link href={`/teaching/courses/${course.id}`} className="underline">
              {course.title}
            </Link>
          </td>
          <td>{course.tutorName}</td>
          <td>{course.lessonCount}</td>
          <td>{course.studentCount}</td>
          <td>
            {courseStatusLabel[course.status]}
            {course.isHidden && ", hidden by an administrator"}
          </td>
        </tr>
      ))}
    </Table>
  );
}
