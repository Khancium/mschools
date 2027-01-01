"use client";

import { useEffect } from "react";

/** Shown when the layout itself fails, so it cannot use the styles or components. */
export default function GlobalError({ error, reset }: { error: Error; reset: () => void }) {
  useEffect(() => window.reportError(error), [error]);
  return (
    <html lang="en">
      <body style={{ fontFamily: "system-ui, sans-serif", padding: 24 }}>
        <title>mschools</title>
        <h1>Something went wrong</h1>
        <button onClick={reset}>Try again</button>
      </body>
    </html>
  );
}
