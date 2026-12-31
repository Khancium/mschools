"use client";

import type { AssistantInput } from "@mschools/validation";
import { useMutation } from "@tanstack/react-query";
import { type FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputField } from "@/components/ui/field";
import { Message } from "@/components/ui/message";
import { useAiEnabled } from "@/lib/ai";
import { api, errorMessage } from "@/lib/api";

type Messages = AssistantInput["messages"];

/** The backend accepts 20 messages. An odd number keeps a question first and last. */
const MAX_SENT = 19;

export function Assistant() {
  const isEnabled = useAiEnabled();
  const [messages, setMessages] = useState<Messages>([]);
  const [question, setQuestion] = useState("");
  const ask = useMutation({
    mutationFn: (sent: Messages) => api.ai.ask(sent.slice(-MAX_SENT)),
    onSuccess: ({ answer }, sent) => {
      setMessages([...sent, { role: "assistant", text: answer.slice(0, 2000) }]);
      setQuestion("");
    },
  });
  if (!isEnabled) return null;
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const text = question.trim();
    if (text) ask.mutate([...messages, { role: "user", text }]);
  };
  return (
    <Card
      title="Ask the assistant"
      description="An AI answers from the help texts on this page and can make mistakes. It cannot see or change your account. Do not enter private details. The conversation is not stored by mschools."
    >
      {messages.length > 0 && (
        <ul aria-live="polite" className="grid gap-3 text-sm">
          {messages.map(({ role, text }, index) => (
            <li key={index} className="break-words whitespace-pre-line">
              <strong>{role === "user" ? "You" : "Assistant"}: </strong>
              {text}
            </li>
          ))}
        </ul>
      )}
      {ask.error && <Message tone="error">{errorMessage(ask.error)}</Message>}
      <form onSubmit={submit} className="grid items-end gap-4 sm:grid-cols-[1fr_auto]">
        <InputField
          label="Your question"
          maxLength={2000}
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
        />
        <Button type="submit" disabled={ask.isPending || !question.trim()}>
          {ask.isPending ? "Answering…" : "Ask"}
        </Button>
      </form>
    </Card>
  );
}
