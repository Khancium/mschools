"use client";

import type { ApplicationReview, CurrentAccount } from "@mschools/types";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { AccountArea } from "@/components/account-area";
import { Avatar } from "@/components/avatar";
import { CvSummary } from "@/components/cv-summary";
import { DocumentList } from "@/components/document-list";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { TextAreaField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { Facts } from "@/components/ui/table";
import { api, errorMessage } from "@/lib/api";
import {
  applicationStatusLabel,
  languageLevelLabel,
  qualificationTypeLabel,
  studentGroupLabel,
  teachingFormatLabel,
} from "@/lib/labels";
import { countryOptions, useLanguages, useSpecializations } from "@/lib/options";

export default function ApplicationPage() {
  const { id } = useParams<{ id: string }>();
  return (
    <AccountArea title="Tutor application" permission="application.review">
      {(account) => <Review id={id} account={account} />}
    </AccountArea>
  );
}

function Review({ id, account }: { id: string; account: CurrentAccount }) {
  const { data, error } = useQuery({
    queryKey: ["admin", "application", id],
    queryFn: () => api.admin.application(id),
  });
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!data) return <Loading />;
  return (
    <>
      <Link href="/admin/applications" className="text-sm underline">
        All applications
      </Link>
      <Content application={data} />
      <Card title="Documents">
        <DocumentList documents={data.documents} />
      </Card>
      {data.userId !== account.id && <CvSummary application={data} />}
      {data.infoRequests.length > 0 && <Questions application={data} />}
      {data.userId === account.id ? (
        <Message tone="error">This is your own application, so you cannot review it.</Message>
      ) : (
        <Actions application={data} />
      )}
      <Notes
        application={data}
        canAdd={data.userId !== account.id && data.status !== "WITHDRAWN"}
      />
      <History application={data} />
    </>
  );
}

function Content({ application }: { application: ApplicationReview }) {
  const languages = useLanguages().data ?? [];
  const specializations = useSpecializations().data ?? [];
  const languageName = (code: string) =>
    languages.find((language) => language.code === code)?.name ?? code;
  const { teaching, education, preferences } = application;
  const name = application.fullName ?? "Deleted user";
  return (
    <>
      <Card
        title={`${name}: ${applicationStatusLabel[application.status]}`}
        description={`Application ${application.applicationNumber}`}
      >
        <Avatar url={application.avatarUrl} name={name} />
        <Facts
          items={[
            ["Email", application.email],
            ["Date of birth", application.dateOfBirth],
            [
              "Country",
              countryOptions().find(({ value }) => value === application.countryCode)?.label,
            ],
            ["City", application.city],
            ["Phone", application.phone],
            ...(application.decisionReason
              ? [["Decision reason", application.decisionReason] as const]
              : []),
          ]}
        />
      </Card>
      <Card title="Teaching">
        <Facts
          items={[
            [
              "Teaches",
              teaching.languagesTaught
                .map(({ code, dialects }) =>
                  dialects.length > 0
                    ? `${languageName(code)} (${dialects.join(", ")})`
                    : languageName(code),
                )
                .join("\n"),
            ],
            [
              "Speaks",
              teaching.languagesSpoken
                .map(({ code, level }) => `${languageName(code)}, ${languageLevelLabel[level]}`)
                .join("\n"),
            ],
            [
              "Specializations",
              teaching.specializationIds
                .map((id) => specializations.find((item) => item.id === id)?.name ?? "Unknown")
                .join(", "),
            ],
            [
              "Students",
              teaching.studentGroups.map((group) => studentGroupLabel[group]).join(", "),
            ],
            ["Years of experience", teaching.experienceYears?.toString()],
            [
              "Format",
              preferences.teachingFormat && teachingFormatLabel[preferences.teachingFormat],
            ],
            [
              "Lesson lengths",
              preferences.lessonDurations.map((value) => `${value} min`).join(", "),
            ],
            ["Availability", preferences.availability],
            ["Methodology", teaching.methodology],
            ["Biography", application.biography],
          ]}
        />
      </Card>
      <Card title="Education">
        <ul className="grid gap-3 text-sm">
          {education.map((item, index) => (
            <li key={index}>
              <strong>{item.title}</strong>, {item.institution}
              <div className="text-muted-foreground">
                {qualificationTypeLabel[item.type]}
                {(item.startedOn || item.completedOn) &&
                  `, ${item.startedOn ?? "?"} to ${item.completedOn ?? "present"}`}
              </div>
            </li>
          ))}
        </ul>
      </Card>
    </>
  );
}

function Questions({ application }: { application: ApplicationReview }) {
  return (
    <Card title="Questions to the applicant">
      <ul className="grid gap-4 text-sm">
        {application.infoRequests.map((item) => (
          <li key={item.id} className="grid gap-1 whitespace-pre-line">
            <strong>{item.message}</strong>
            <span>{item.response ?? "Waiting for an answer."}</span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function useReviewAction(id: string, action: (text: string) => Promise<ApplicationReview>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: (application) => {
      queryClient.setQueryData(["admin", "application", id], application);
      // Lists and counts changed too. The open application is already up to date.
      void queryClient.invalidateQueries({ queryKey: ["admin", "applications"] });
      void queryClient.invalidateQueries({ queryKey: ["admin", "overview"] });
    },
  });
}

function Actions({ application }: { application: ApplicationReview }) {
  const { id, status } = application;
  const [text, setText] = useState("");
  const start = useReviewAction(id, () => api.admin.startReview(id));
  const ask = useReviewAction(id, (message) => api.admin.requestInfo(id, message));
  const reject = useReviewAction(id, (reason) => api.admin.reject(id, reason));
  const approve = useReviewAction(id, () => api.admin.approve(id));
  const actions = [start, ask, reject, approve];
  const isPending = actions.some((action) => action.isPending);
  const error = actions.find((action) => action.error)?.error;

  if (status !== "PENDING" && status !== "UNDER_REVIEW") return null;
  if (status === "PENDING") {
    return (
      <Card title="Review">
        {error && <Message tone="error">{errorMessage(error)}</Message>}
        <Button
          className="justify-self-start"
          disabled={isPending}
          onClick={() => start.mutate("")}
        >
          Start review
        </Button>
      </Card>
    );
  }

  const isWaiting = application.infoRequests.some((item) => !item.respondedAt);
  const hasText = text.trim().length >= 3;
  const run = (action: typeof ask, question?: string) => {
    if (question && !window.confirm(question)) return;
    for (const other of actions) other.reset();
    action.mutate(text, { onSuccess: () => setText("") });
  };
  return (
    <Card
      title="Review"
      description="The applicant sees your question or your reason for rejecting."
    >
      <TextAreaField
        label="Question or rejection reason"
        maxLength={2000}
        value={text}
        onChange={(event) => setText(event.target.value)}
      />
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      <div className="flex flex-wrap gap-3">
        <Button
          disabled={isPending || hasText}
          onClick={() => run(approve, "Approve this application? The applicant becomes a tutor.")}
        >
          Approve
        </Button>
        <Button
          variant="outline"
          disabled={isPending || !hasText || isWaiting}
          onClick={() => run(ask)}
        >
          Ask for information
        </Button>
        <Button
          variant="destructive"
          disabled={isPending || !hasText}
          onClick={() => run(reject, "Reject this application?")}
        >
          Reject
        </Button>
      </div>
      {isWaiting && (
        <p className="text-sm text-muted-foreground">
          The applicant has not answered your last question yet.
        </p>
      )}
    </Card>
  );
}

function Notes({ application, canAdd }: { application: ApplicationReview; canAdd: boolean }) {
  const [text, setText] = useState("");
  const add = useReviewAction(application.id, (body) => api.admin.addNote(application.id, body));
  return (
    <Card title="Internal notes" description="Only administrators can see these.">
      <ul className="grid gap-3 text-sm">
        {application.notes.map((note) => (
          <li key={note.id}>
            <p className="whitespace-pre-line">{note.body}</p>
            <p className="text-muted-foreground">
              {note.authorName}, {new Date(note.createdAt).toLocaleString()}
            </p>
          </li>
        ))}
      </ul>
      {canAdd && (
        <>
          <TextAreaField
            label="New note"
            rows={3}
            maxLength={2000}
            value={text}
            onChange={(event) => setText(event.target.value)}
          />
          {add.error && <Message tone="error">{errorMessage(add.error)}</Message>}
          <Button
            variant="outline"
            className="justify-self-start"
            disabled={text.trim().length < 3 || add.isPending}
            onClick={() => add.mutate(text, { onSuccess: () => setText("") })}
          >
            Add note
          </Button>
        </>
      )}
    </Card>
  );
}

function History({ application }: { application: ApplicationReview }) {
  return (
    <Card title="History">
      <ol className="grid gap-2 text-sm">
        {application.events.map((event) => (
          <li key={event.id}>
            {applicationStatusLabel[event.toStatus]}
            <span className="text-muted-foreground">
              {" "}
              by {event.actorName ?? "the system"}, {new Date(event.createdAt).toLocaleString()}
            </span>
          </li>
        ))}
      </ol>
    </Card>
  );
}
