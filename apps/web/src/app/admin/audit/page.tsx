"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { AccountArea } from "@/components/account-area";
import { Pager } from "@/components/pager";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { Table } from "@/components/ui/table";
import { api, errorMessage } from "@/lib/api";

export default function AuditPage() {
  return (
    <AccountArea title="Audit log" permission="audit.view">
      {() => <AuditLog />}
    </AccountArea>
  );
}

function AuditLog() {
  const [filters, setFilters] = useState<{ page: number; action?: string }>({ page: 1 });
  const { data, error } = useQuery({
    queryKey: ["admin", "audit", filters],
    queryFn: () => api.admin.auditLogs(filters),
    placeholderData: keepPreviousData,
  });
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const action = String(new FormData(event.currentTarget).get("action") ?? "").trim();
    setFilters({ page: 1, ...(action && { action }) });
  };
  return (
    <>
      <form onSubmit={search} className="flex flex-wrap items-end gap-3">
        <InputField label="Action, such as application or role" name="action" type="search" />
        <Button type="submit">Search</Button>
      </form>
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      {!data && !error && <Loading />}
      {data && (
        <>
          <Table
            headings={["Time", "Who", "Action", "Record", "Details"]}
            empty={data.data.length === 0 && "No entries match."}
          >
            {data.data.map((entry) => (
              <tr key={entry.id}>
                <td className="whitespace-nowrap">{new Date(entry.createdAt).toLocaleString()}</td>
                <td>{entry.actorName ?? "System"}</td>
                <td>{entry.action}</td>
                <td className="font-mono text-xs break-all">
                  {entry.resourceType} {entry.resourceId}
                </td>
                <td className="font-mono text-xs break-all">
                  {Object.entries(entry.metadata)
                    .map(([key, value]) => `${key}: ${String(value)}`)
                    .join(", ")}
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
