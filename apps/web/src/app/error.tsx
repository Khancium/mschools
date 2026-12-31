"use client";

import { Button } from "@/components/ui/button";
import { Message } from "@/components/ui/message";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="mx-auto grid max-w-md gap-4 p-6">
      <Message tone="error">This page could not be loaded.</Message>
      <Button variant="outline" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
