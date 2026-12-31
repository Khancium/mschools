"use client";

import { recommendationInputSchema } from "@mschools/validation";
import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextAreaField } from "@/components/ui/field";
import { Message } from "@/components/ui/message";
import { useAiEnabled } from "@/lib/ai";
import { api, errorMessage } from "@/lib/api";
import { TutorResult } from "./tutor-result";

export function Recommendations() {
  const isEnabled = useAiEnabled();
  const [problem, setProblem] = useState<string>();
  const recommend = useMutation({ mutationFn: api.ai.recommendTutors });
  if (!isEnabled) return null;
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const goal = new FormData(event.currentTarget).get("goal");
    const input = recommendationInputSchema.safeParse({ goal });
    setProblem(input.error?.issues[0]?.message);
    if (input.success) recommend.mutate(input.data.goal);
  };
  return (
    <Card
      title="Suggestions by AI"
      description="Describe your goal, level and budget, without private details. The text is sent to the AI service. Compare the tutors yourself before you book."
    >
      <form onSubmit={submit} className="grid gap-4">
        <TextAreaField
          label="What do you want to learn?"
          name="goal"
          rows={3}
          maxLength={1000}
          error={problem}
        />
        <Button type="submit" className="justify-self-start" disabled={recommend.isPending}>
          {recommend.isPending ? "Looking for tutors…" : "Suggest tutors"}
        </Button>
      </form>
      {recommend.error && <Message tone="error">{errorMessage(recommend.error)}</Message>}
      {recommend.data?.length === 0 && (
        <p className="text-sm">No tutor fits this well. Try the search below.</p>
      )}
      {recommend.data && recommend.data.length > 0 && (
        <ul aria-label="Suggested tutors" className="grid gap-4">
          {recommend.data.map(({ reason, ...tutor }) => (
            <TutorResult key={tutor.slug} tutor={tutor} reason={reason} />
          ))}
        </ul>
      )}
    </Card>
  );
}
