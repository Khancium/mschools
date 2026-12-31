"use client";

import { TUTOR_APPLICATION_STATUSES, type TutorApplicationStatus } from "@mschools/constants";
import type { ApplicationListQuery } from "@mschools/validation";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { AccountArea } from "@/components/account-area";
import { Pager } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { InputField, SelectField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { Table } from "@/components/ui/table";
import { api, errorMessage } from "@/lib/api";
import { applicationStatusLabel } from "@/lib/labels";

export default function ApplicationsPage() {
  return (
    <AccountArea title="Tutor applications" permission="application.review">
      {() => <ApplicationList />}
    </AccountArea>
  );
}

const statuses = TUTOR_APPLICATION_STATUSES.filter((status) => status !== "DRAFT");

function ApplicationList() {
  const [filters, setFilters] = useState<Partial<ApplicationListQuery>>({ page: 1 });
  const { data, error } = useQuery({
    queryKey: ["admin", "applications", filters],
    queryFn: () => api.admin.applications(filters),
    placeholderData: keepPreviousData,
  });

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const text = (name: string) => String(values.get(name) ?? "").trim() || undefined;
    setFilters({
      page: 1,
      search: text("search"),
      status: text("status") as Exclude<TutorApplicationStatus, "DRAFT"> | undefined,
    });
  };

  return (
    <>
      <form onSubmit={applyFilters} className="grid items-end gap-4 sm:grid-cols-[1fr_auto_auto]">
        <InputField label="Name or email" name="search" type="search" />
        <SelectField label="Status" name="status">
          <option value="">Any</option>
          {statuses.map((status) => (
            <option key={status} value={status}>
              {applicationStatusLabel[status]}
            </option>
          ))}
        </SelectField>
        <Button type="submit">Search</Button>
      </form>
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      {!data && !error && <Loading />}
      {data && (
        <>
          <Table
            headings={["Number", "Applicant", "Submitted", "Status"]}
            empty={data.data.length === 0 && "No applications match."}
          >
            {data.data.map((item) => (
              <tr key={item.id}>
                <td>{item.applicationNumber}</td>
                <td>
                  <Link href={`/admin/applications/${item.id}`} className="underline">
                    {item.fullName ?? "Deleted user"}
                  </Link>
                  <div className="text-muted-foreground">{item.email}</div>
                </td>
                <td>{new Date(item.submittedAt).toLocaleDateString()}</td>
                <td>
                  {applicationStatusLabel[item.status]}
                  {item.awaitingApplicant && ", waiting for an answer"}
                </td>
              </tr>
            ))}
          </Table>
          <Pager meta={data.meta} onPage={(page) => setFilters({ ...filters, page })} />
        </>
      )}
    </>
  );
}
