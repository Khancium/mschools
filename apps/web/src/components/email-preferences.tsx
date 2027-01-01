"use client";

import { OPTIONAL_EMAILS, type OptionalEmail } from "@mschools/constants";
import type { EmailPreferences } from "@mschools/validation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Card } from "@/components/ui/card";
import { CheckboxGroup } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";

const preferencesKey = ["email-preferences"];

const label: Record<OptionalEmail, string> = {
  bookings: "Lessons and reminders",
  courses: "Courses",
  announcements: "Announcements",
};

export function EmailPreferencesCard() {
  const queryClient = useQueryClient();
  const { data, error } = useQuery({ queryKey: preferencesKey, queryFn: api.emailPreferences });
  // Set during the click. The state of the mutation follows later, and the box would jump back.
  const [chosen, setChosen] = useState<EmailPreferences>();
  const save = useMutation({
    mutationFn: api.saveEmailPreferences,
    // Quick clicks are saved in their order.
    scope: { id: "email-preferences" },
    onSuccess: (saved) => queryClient.setQueryData(preferencesKey, saved),
    // Back to what is really saved.
    onError: () => setChosen(undefined),
  });
  const shown = chosen ?? data;
  const problem = error ?? save.error;
  return (
    <Card
      title="Emails"
      description="Emails about your account and your tutor application are always sent. Notifications in the app are not affected."
    >
      {problem && <Message tone="error">{errorMessage(problem)}</Message>}
      {!shown && !error && <Loading />}
      {shown && (
        <CheckboxGroup
          label="Email me about"
          options={OPTIONAL_EMAILS.map((value) => ({ value, label: label[value] }))}
          value={OPTIONAL_EMAILS.filter((kind) => shown[kind])}
          onChange={(kinds) => {
            const next = Object.fromEntries(
              OPTIONAL_EMAILS.map((kind) => [kind, kinds.includes(kind)]),
            ) as unknown as EmailPreferences;
            setChosen(next);
            save.mutate(next);
          }}
        />
      )}
      {save.isSuccess && <Message tone="success">Email settings saved.</Message>}
    </Card>
  );
}
