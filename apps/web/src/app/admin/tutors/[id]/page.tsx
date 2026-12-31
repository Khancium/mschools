"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { AccountArea } from "@/components/account-area";
import { AvailabilityEditor } from "@/components/availability-editor";
import { CourseList } from "@/components/course-list";
import { ServiceManager } from "@/components/service-manager";
import { TutorProfileEditor } from "@/components/tutor-profile-editor";

export default function ManageTutorPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <AccountArea title="Manage tutor" permission="user.manage">
      {(account) => (
        <>
          <Link href={`/admin/users/${id}`} className="text-sm underline">
            Account of this tutor
          </Link>
          <TutorProfileEditor tutorId={id} canSuspend={account.id !== id} />
          <h2 className="text-xl font-semibold">Services</h2>
          <ServiceManager tutorId={id} />
          <h2 className="text-xl font-semibold">Availability</h2>
          <AvailabilityEditor tutorId={id} />
          <h2 className="text-xl font-semibold">Courses</h2>
          <CourseList tutorId={id} />
        </>
      )}
    </AccountArea>
  );
}
