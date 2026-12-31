"use client";

import { ADMIN_ROLES, type AdminRole } from "@mschools/constants";
import type { CurrentAccount, UserDetail } from "@mschools/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AccountArea } from "@/components/account-area";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { roleLabel, statusLabel } from "@/lib/labels";

export default function UserPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <AccountArea title="User" permission="user.manage">
      {(account) => <User id={id} account={account} />}
    </AccountArea>
  );
}

function User({ id, account }: { id: string; account: CurrentAccount }) {
  const { data, error } = useQuery({
    queryKey: ["admin", "user", id],
    queryFn: () => api.admin.user(id),
  });
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!data) return <Loading />;

  const facts = [
    ["Email", data.email ?? "—"],
    ["Status", statusLabel[data.status]],
    ["Roles", data.roles.map((role) => roleLabel[role]).join(", ") || "—"],
    ["Country", data.countryCode ?? "—"],
    ["Time zone", data.timeZone],
    ["Registered", new Date(data.createdAt).toLocaleDateString()],
    ...(data.suspendedReason ? [["Suspension reason", data.suspendedReason]] : []),
  ];
  const isSelf = account.id === data.id;
  return (
    <>
      <Link href="/admin/users" className="text-sm underline">
        All users
      </Link>
      <Card title={data.fullName}>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          {facts.map(([label, value]) => (
            <div key={label}>
              <dt className="text-muted-foreground">{label}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      </Card>
      {data.roles.includes("TUTOR") && data.status !== "DEACTIVATED" && (
        <Link
          href={`/admin/tutors/${data.id}`}
          className={buttonVariants({ variant: "outline", className: "justify-self-start" })}
        >
          Manage tutor profile and services
        </Link>
      )}
      {isSelf && (
        <p className="text-sm text-muted-foreground">You cannot change your own account here.</p>
      )}
      {!isSelf && data.status !== "DEACTIVATED" && (
        <>
          <Access user={data} />
          {account.permissions.includes("admin.manage") && <AdminRoles user={data} />}
        </>
      )}
    </>
  );
}

/** Shows the returned account at once and refreshes the list. */
function useUserAction<T>(id: string, action: (input: T) => Promise<UserDetail>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: (user) => {
      queryClient.setQueryData(["admin", "user", id], user);
      return queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });
}

function Access({ user }: { user: UserDetail }) {
  const [reason, setReason] = useState("");
  const suspend = useUserAction(user.id, (text: string) =>
    api.admin.suspend(user.id, { reason: text }),
  );
  const reactivate = useUserAction(user.id, () => api.admin.reactivate(user.id));
  const error = suspend.error ?? reactivate.error;
  return (
    <Card title="Access">
      <div className="grid gap-4 sm:max-w-sm sm:justify-items-start">
        {user.status === "ACTIVE" ? (
          <>
            <InputField
              label="Reason for suspension"
              value={reason}
              onChange={(event) => setReason(event.target.value)}
            />
            <Button
              variant="destructive"
              disabled={reason.trim().length < 3 || suspend.isPending}
              onClick={() => suspend.mutate(reason, { onSuccess: () => setReason("") })}
            >
              Suspend account
            </Button>
          </>
        ) : (
          <Button disabled={reactivate.isPending} onClick={() => reactivate.mutate(undefined)}>
            Reactivate account
          </Button>
        )}
        {error && <Message tone="error">{errorMessage(error)}</Message>}
      </div>
    </Card>
  );
}

function AdminRoles({ user }: { user: UserDetail }) {
  const change = useUserAction(user.id, ({ role, held }: { role: AdminRole; held: boolean }) =>
    held ? api.admin.revokeRole(user.id, role) : api.admin.grantRole(user.id, role),
  );
  const request = (role: AdminRole, held: boolean) => {
    const question = held
      ? `Remove the ${roleLabel[role]} role from ${user.fullName}?`
      : `Give ${user.fullName} the ${roleLabel[role]} role?`;
    if (window.confirm(question)) change.mutate({ role, held });
  };
  return (
    <Card title="Administrative roles">
      <div className="flex flex-wrap gap-3">
        {ADMIN_ROLES.map((role) => {
          const held = user.roles.includes(role);
          return (
            <Button
              key={role}
              variant="outline"
              disabled={change.isPending || (!held && user.status !== "ACTIVE")}
              onClick={() => request(role, held)}
            >
              {held ? "Remove" : "Grant"} {roleLabel[role]}
            </Button>
          );
        })}
      </div>
      {change.error && <Message tone="error">{errorMessage(change.error)}</Message>}
    </Card>
  );
}
