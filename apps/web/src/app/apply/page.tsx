"use client";

import type { TutorApplication } from "@mschools/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AccountArea } from "@/components/account-area";
import { DocumentList } from "@/components/document-list";
import { DocumentUpload } from "@/components/document-upload";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextAreaField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { accountKey } from "@/lib/account";
import { api, errorMessage } from "@/lib/api";
import { applicationStatusLabel } from "@/lib/labels";
import { ApplicationForm } from "./application-form";

const applicationKey = ["application"];

export default function ApplyPage() {
  return <AccountArea title="Become a tutor">{() => <Application />}</AccountArea>;
}

function Application() {
  const queryClient = useQueryClient();
  const { data, error } = useQuery({
    queryKey: applicationKey,
    queryFn: api.applications.mine,
  });
  const update = (application: TutorApplication) =>
    queryClient.setQueryData(applicationKey, application);

  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (data === undefined) return <Loading />;
  if (data?.status === "DRAFT") {
    return <ApplicationForm key={data.id} application={data} onChange={update} />;
  }
  return (
    <>
      {data && <Status application={data} onChange={update} />}
      {(!data || data.status === "REJECTED" || data.status === "WITHDRAWN") && (
        <Start again={data !== null} onStart={update} />
      )}
    </>
  );
}

type OnChange = (application: TutorApplication) => void;

function Start({ again, onStart }: { again: boolean; onStart: OnChange }) {
  const create = useMutation({ mutationFn: api.applications.create, onSuccess: onStart });
  return (
    <Card
      title={again ? "Apply again" : "Teach on mschools"}
      description="Tell us about your teaching and upload your CV. You can save a draft and finish it later. An administrator reviews every application."
    >
      {create.error && <Message tone="error">{errorMessage(create.error)}</Message>}
      <Button
        className="justify-self-start"
        disabled={create.isPending}
        onClick={() => create.mutate()}
      >
        Start application
      </Button>
    </Card>
  );
}

const explanation: Partial<Record<TutorApplication["status"], string>> = {
  PENDING: "We received your application. An administrator will review it.",
  UNDER_REVIEW: "An administrator is reviewing your application.",
  APPROVED: "Congratulations! You are now a tutor.",
  REJECTED: "We could not approve your application this time.",
  WITHDRAWN: "You withdrew this application.",
};

function Status({ application, onChange }: { application: TutorApplication; onChange: OnChange }) {
  const queryClient = useQueryClient();
  const withdraw = useMutation({
    mutationFn: () => api.applications.withdraw(application.id),
    onSuccess: onChange,
  });
  const { status, infoRequests, decisionReason } = application;
  const question = status === "UNDER_REVIEW" && infoRequests.find((item) => !item.respondedAt);
  const isOpen = status === "PENDING" || status === "UNDER_REVIEW";
  return (
    <>
      <Card
        title={`Application ${application.applicationNumber}: ${applicationStatusLabel[status]}`}
        description={explanation[status]}
      >
        {decisionReason && status === "REJECTED" && (
          <p className="text-sm whitespace-pre-line">
            <strong>Reason:</strong> {decisionReason}
          </p>
        )}
        {status === "APPROVED" && (
          <Button
            className="justify-self-start"
            onClick={() => void queryClient.invalidateQueries({ queryKey: accountKey })}
          >
            Refresh my account
          </Button>
        )}
        {!question && <DocumentList documents={application.documents} />}
        {withdraw.error && <Message tone="error">{errorMessage(withdraw.error)}</Message>}
        {isOpen && (
          <Button
            variant="outline"
            className="justify-self-start"
            disabled={withdraw.isPending}
            onClick={() => {
              if (window.confirm("Withdraw this application?")) withdraw.mutate();
            }}
          >
            Withdraw application
          </Button>
        )}
      </Card>
      {question && (
        <Answer
          key={question.id}
          application={application}
          message={question.message}
          onChange={onChange}
        />
      )}
    </>
  );
}

function Answer({
  application,
  message,
  onChange,
}: {
  application: TutorApplication;
  message: string;
  onChange: OnChange;
}) {
  const [text, setText] = useState("");
  const answer = useMutation({
    mutationFn: () => api.applications.answer(application.id, text),
    onSuccess: onChange,
  });
  return (
    <Card title="We need more information">
      <p className="text-sm whitespace-pre-line">{message}</p>
      <DocumentUpload application={application} onChange={onChange} />
      <TextAreaField
        label="Your answer"
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {answer.error && <Message tone="error">{errorMessage(answer.error)}</Message>}
      <Button
        className="justify-self-start"
        disabled={text.trim().length < 3 || answer.isPending}
        onClick={() => answer.mutate()}
      >
        Send answer
      </Button>
    </Card>
  );
}
