"use client";

import { ACCOUNT_STATUSES, type AccountStatus, type Role, ROLES } from "@mschools/constants";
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
import { roleLabel, statusLabel } from "@/lib/labels";

export default function UsersPage() {
  return (
    <AccountArea title="Users" permission="user.manage">
      {() => <UserList />}
    </AccountArea>
  );
}

interface Filters {
  search?: string;
  role?: Role;
  status?: AccountStatus;
  page: number;
}

function UserList() {
  const [filters, setFilters] = useState<Filters>({ page: 1 });
  const { data, error } = useQuery({
    queryKey: ["admin", "users", filters],
    queryFn: () => api.admin.users(filters),
    placeholderData: keepPreviousData,
  });

  const applyFilters = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const text = (name: string) => String(values.get(name) ?? "").trim() || undefined;
    setFilters({
      page: 1,
      search: text("search"),
      role: text("role") as Role | undefined,
      status: text("status") as AccountStatus | undefined,
    });
  };

  return (
    <>
      <form
        onSubmit={applyFilters}
        className="grid items-end gap-4 sm:grid-cols-[1fr_auto_auto_auto]"
      >
        <InputField label="Name or email" name="search" type="search" />
        <SelectField label="Role" name="role">
          <option value="">Any</option>
          {ROLES.map((role) => (
            <option key={role} value={role}>
              {roleLabel[role]}
            </option>
          ))}
        </SelectField>
        <SelectField label="Status" name="status">
          <option value="">Any</option>
          {ACCOUNT_STATUSES.map((status) => (
            <option key={status} value={status}>
              {statusLabel[status]}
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
            headings={["Name", "Email", "Roles", "Status"]}
            empty={data.data.length === 0 && "No users match."}
          >
            {data.data.map((user) => (
              <tr key={user.id}>
                <td>
                  <Link href={`/admin/users/${user.id}`} className="underline">
                    {user.fullName}
                  </Link>
                </td>
                <td>{user.email ?? "—"}</td>
                <td>{user.roles.map((role) => roleLabel[role]).join(", ") || "—"}</td>
                <td>{statusLabel[user.status]}</td>
              </tr>
            ))}
          </Table>
          <Pager meta={data.meta} onPage={(page) => setFilters({ ...filters, page })} />
        </>
      )}
    </>
  );
}
