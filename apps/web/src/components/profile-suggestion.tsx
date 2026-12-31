"use client";

import type { ProfileSuggestion as Suggestion } from "@mschools/types";
import { profileSuggestionInputSchema } from "@mschools/validation";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/field";
import { Message } from "@/components/ui/message";
import { useAiEnabled } from "@/lib/ai";
import { api, errorMessage } from "@/lib/api";

interface Props {
  current: Suggestion;
  onAccept: (suggestion: Suggestion) => void;
}

/** Fills the form at most. The tutor reads the text and saves it. */
export function ProfileSuggestion({ current, onAccept }: Props) {
  const isEnabled = useAiEnabled();
  const [wish, setWish] = useState("");
  const [problem, setProblem] = useState<string>();
  const suggest = useMutation({ mutationFn: api.ai.suggestProfile });
  if (!isEnabled) return null;
  const { data } = suggest;
  const { headline, biography, methodology } = current;
  const ask = () => {
    const input = profileSuggestionInputSchema.safeParse({
      headline,
      biography,
      methodology,
      wish,
    });
    setProblem(input.error?.issues[0]?.message);
    if (input.success) suggest.mutate(input.data);
  };
  return (
    <section className="grid gap-4 rounded-lg border p-4">
      <div>
        <h3 className="font-semibold">Improve the text with AI</h3>
        <p className="text-sm text-muted-foreground">
          Your headline, biography and methodology are sent to the AI service. Nothing changes until
          you use the suggestion and save the profile.
        </p>
      </div>
      <InputField
        label="Your wish (optional)"
        placeholder="Shorter and friendlier"
        maxLength={500}
        value={wish}
        onChange={(event) => setWish(event.target.value)}
      />
      {problem && <Message tone="error">{problem}</Message>}
      {suggest.error && <Message tone="error">{errorMessage(suggest.error)}</Message>}
      {data && (
        <div className="grid gap-3 text-sm whitespace-pre-line">
          <p>
            <strong>{data.headline}</strong>
          </p>
          <p>{data.biography}</p>
          <p>{data.methodology}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-3">
        {data && (
          <Button
            onClick={() => {
              onAccept(data);
              suggest.reset();
            }}
          >
            Use this text
          </Button>
        )}
        <Button variant="outline" disabled={suggest.isPending} onClick={ask}>
          {suggest.isPending ? "Writing…" : data ? "Suggest another text" : "Suggest a text"}
        </Button>
      </div>
    </section>
  );
}
