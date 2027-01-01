"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Message } from "@/components/ui/message";

export default function ErrorPage({ error, reset }: { error: Error; reset: () => void }) {
  // React handled the error, so the browser and the error monitoring have not seen it.
  useEffect(() => window.reportError(error), [error]);

  return (
    <main className="mx-auto grid max-w-md gap-4 p-6">
      <Message tone="error">This page could not be loaded.</Message>
      <Button variant="outline" onClick={reset}>
        Try again
      </Button>
    </main>
  );
}
