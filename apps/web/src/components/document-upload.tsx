"use client";

import {
  DOCUMENT_MIME_TYPES,
  DOCUMENT_TYPES,
  type DocumentType,
  MAX_DOCUMENT_BYTES,
} from "@mschools/constants";
import type { TutorApplication } from "@mschools/types";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { DocumentList } from "@/components/document-list";
import { FileButton } from "@/components/file-button";
import { SelectField } from "@/components/ui/field";
import { Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { documentTypeLabel } from "@/lib/labels";

interface DocumentUploadProps {
  application: TutorApplication;
  onChange: (application: TutorApplication) => void;
}

export function DocumentUpload({ application, onChange }: DocumentUploadProps) {
  const [type, setType] = useState<DocumentType>("CV");
  const upload = useMutation({
    mutationFn: (file: File) => {
      if (file.size > MAX_DOCUMENT_BYTES) throw new Error("The file is larger than 10 MB");
      const filename = file.name.slice(-200);
      return api.applications.upload(application.id, { type, filename }, file);
    },
    onSuccess: onChange,
  });
  const remove = useMutation({
    mutationFn: (id: string) => api.applications.removeDocument(application.id, id),
    onSuccess: onChange,
  });
  const error = upload.error ?? remove.error;
  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-end gap-3">
        <SelectField
          label="Document type"
          value={type}
          onChange={(event) => setType(event.target.value as DocumentType)}
        >
          {DOCUMENT_TYPES.map((value) => (
            <option key={value} value={value}>
              {documentTypeLabel[value]}
            </option>
          ))}
        </SelectField>
        <FileButton
          label={upload.isPending ? "Uploading…" : "Upload file"}
          accept={DOCUMENT_MIME_TYPES.join(",")}
          disabled={upload.isPending}
          onFile={(file) => upload.mutate(file)}
        />
      </div>
      <p className="text-sm text-muted-foreground">PDF, JPEG or PNG, up to 10 MB each.</p>
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      <DocumentList
        documents={application.documents}
        onRemove={application.status === "DRAFT" ? (id) => remove.mutate(id) : undefined}
      />
    </div>
  );
}
