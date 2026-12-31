"use client";

import { ACCOUNT_STATUSES, type AccountStatus, type Role, ROLES } from "@mschools/constants";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { type FormEvent, useState } from "react";
import { AccountArea } from "@/components/account-area";
import { Button } from "@/components/ui/button";
import { InputField, SelectField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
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

  const pages = data ? Math.max(1, Math.ceil(data.meta.total / data.meta.pageSize)) : 1;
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
          <div className="overflow-x-auto rounded-xl border">
            <table className="w-full text-left text-sm">
              <thead className="border-b text-muted-foreground">
                <tr>
                  {["Name", "Email", "Roles", "Status"].map((heading) => (
                    <th key={heading} scope="col" className="px-4 py-2 font-medium">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {data.data.map((user) => (
                  <tr key={user.id} className="border-b last:border-0">
                    <td className="px-4 py-2">
                      <Link href={`/admin/users/${user.id}`} className="underline">
                        {user.fullName}
                      </Link>
                    </td>
                    <td className="px-4 py-2">{user.email ?? "—"}</td>
                    <td className="px-4 py-2">
                      {user.roles.map((role) => roleLabel[role]).join(", ") || "—"}
                    </td>
                    <td className="px-4 py-2">{statusLabel[user.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.data.length === 0 && (
              <p className="p-4 text-sm text-muted-foreground">No users match.</p>
            )}
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Button
              variant="outline"
              disabled={filters.page <= 1}
              onClick={() => setFilters({ ...filters, page: filters.page - 1 })}
            >
              Previous
            </Button>
            <span>
              Page {filters.page} of {pages}, {data.meta.total} in total
            </span>
            <Button
              variant="outline"
              disabled={filters.page >= pages}
              onClick={() => setFilters({ ...filters, page: filters.page + 1 })}
            >
              Next
            </Button>
          </div>
        </>
      )}
    </>
  );
}
