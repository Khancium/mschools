"use client";

import type { ApplicationReview } from "@mschools/types";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Message } from "@/components/ui/message";
import { useAiEnabled } from "@/lib/ai";
import { api, errorMessage } from "@/lib/api";

export function CvSummary({ application }: { application: ApplicationReview }) {
  const isEnabled = useAiEnabled();
  const summarize = useMutation({ mutationFn: () => api.ai.summarizeCv(application.id) });
  if (!isEnabled || !application.documents.some(({ type }) => type === "CV")) return null;
  const { data } = summarize;
  return (
    <Card
      title="CV summary by AI"
      description="It can contain mistakes, so check the CV itself. The decision is yours. The CV is sent to the AI service, this is recorded in the audit log, and the summary is not stored."
    >
      {summarize.error && <Message tone="error">{errorMessage(summarize.error)}</Message>}
      {data && (
        <div className="grid gap-4 text-sm">
          <p className="text-muted-foreground">From {data.filename}</p>
          <p>{data.summary}</p>
          <Section title="Experience" items={data.experience} />
          <Section title="Qualifications" items={data.qualifications} />
          <Section title="Languages" items={data.languages} />
          <Section title="Unclear in the CV" items={data.unclear} />
        </div>
      )}
      <Button
        variant="outline"
        className="justify-self-start"
        disabled={summarize.isPending}
        onClick={() => summarize.mutate()}
      >
        {summarize.isPending ? "Reading the CV…" : data ? "Summarize again" : "Summarize the CV"}
      </Button>
    </Card>
  );
}

function Section({ title, items }: { title: string; items: string[] }) {
  if (items.length === 0) return null;
  return (
    <div className="grid gap-1">
      <h3 className="font-semibold">{title}</h3>
      <ul className="list-disc pl-5">
        {items.map((item, index) => (
          <li key={index}>{item}</li>
        ))}
      </ul>
    </div>
  );
}
