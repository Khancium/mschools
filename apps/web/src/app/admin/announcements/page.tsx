"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ANNOUNCEMENT_AUDIENCES, type AnnouncementAudience } from "@mschools/constants";
import { type AnnouncementInput, announcementSchema } from "@mschools/validation";
import { useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { AccountArea } from "@/components/account-area";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputField, SelectField, TextAreaField } from "@/components/ui/field";
import { Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";

const audienceLabel: Record<AnnouncementAudience, string> = {
  EVERYONE: "Everyone",
  TUTORS: "Tutors",
};

const blank: AnnouncementInput = { title: "", body: "", audience: "EVERYONE", sendEmail: false };

export default function AnnouncementsPage() {
  return (
    <AccountArea title="Announcements" permission="report.view">
      {() => <AnnouncementForm />}
    </AccountArea>
  );
}

function AnnouncementForm() {
  const { register, handleSubmit, formState, reset } = useForm({
    resolver: zodResolver(announcementSchema),
    defaultValues: blank,
  });
  const { errors } = formState;
  const send = useMutation({ mutationFn: api.admin.announce, onSuccess: () => reset(blank) });
  const submit = handleSubmit((values) => {
    const audience = audienceLabel[values.audience].toLowerCase();
    if (window.confirm(`Send this to ${audience}? It cannot be taken back.`)) send.mutate(values);
  });
  return (
    <Card title="New announcement" description="Appears in the notifications of active accounts.">
      <form onSubmit={submit} noValidate className="grid gap-4">
        <InputField label="Title" error={errors.title?.message} {...register("title")} />
        <TextAreaField label="Message" error={errors.body?.message} {...register("body")} />
        <SelectField label="Send to" {...register("audience")}>
          {ANNOUNCEMENT_AUDIENCES.map((audience) => (
            <option key={audience} value={audience}>
              {audienceLabel[audience]}
            </option>
          ))}
        </SelectField>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" {...register("sendEmail")} />
          Also email the people who accept announcements by email
        </label>
        {send.error && <Message tone="error">{errorMessage(send.error)}</Message>}
        {send.data && <Message tone="success">Sent. Recipients: {send.data.recipients}.</Message>}
        <Button type="submit" className="justify-self-start" disabled={send.isPending}>
          Send announcement
        </Button>
      </form>
    </Card>
  );
}
