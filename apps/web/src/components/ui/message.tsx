import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Message({ tone, children }: { tone: "error" | "success"; children: ReactNode }) {
  return (
    <p
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-md border px-3 py-2 text-sm",
        tone === "error" && "border-destructive/40 text-destructive",
      )}
    >
      {children}
    </p>
  );
}

export const Loading = () => (
  <p role="status" className="p-6 text-center text-sm text-muted-foreground">
    Loading…
  </p>
);
