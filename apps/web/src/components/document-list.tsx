"use client";

import type { ApplicationDocument } from "@mschools/types";
import { useMutation } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { documentTypeLabel } from "@/lib/labels";

interface DocumentListProps {
  documents: ApplicationDocument[];
  onRemove?: ((id: string) => void) | undefined;
}

export function DocumentList({ documents, onRemove }: DocumentListProps) {
  const open = useMutation({
    mutationFn: api.applications.documentLink,
    // The link downloads the file, so this page stays open.
    onSuccess: ({ url }) => window.location.assign(url),
  });
  if (documents.length === 0) {
    return <p className="text-sm text-muted-foreground">No documents yet.</p>;
  }
  return (
    <div className="grid gap-3">
      <ul className="divide-y rounded-md border text-sm">
        {documents.map(({ id, type, filename, sizeBytes }) => (
          <li key={id} className="flex flex-wrap items-center gap-3 px-3 py-2">
            <span className="min-w-0 flex-1 break-words">
              {filename}{" "}
              <span className="text-muted-foreground">
                {documentTypeLabel[type]}, {Math.max(1, Math.round(sizeBytes / 1024))} KB
              </span>
            </span>
            <Button
              variant="outline"
              aria-label={`Download ${filename}`}
              onClick={() => open.mutate(id)}
            >
              Download
            </Button>
            {onRemove && (
              <Button
                variant="ghost"
                aria-label={`Remove ${filename}`}
                onClick={() => onRemove(id)}
              >
                Remove
              </Button>
            )}
          </li>
        ))}
      </ul>
      {open.error && <Message tone="error">{errorMessage(open.error)}</Message>}
    </div>
  );
}
