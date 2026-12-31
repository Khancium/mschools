"use client";

import type { TutorProfile } from "@mschools/types";
import { type TutorProfileInput, tutorProfileSchema } from "@mschools/validation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { ProfileSuggestion } from "@/components/profile-suggestion";
import { QualificationFields, TeachingFields } from "@/components/teaching-fields";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputField, TextAreaField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { api, errorMessage } from "@/lib/api";
import { tutorStatusLabel } from "@/lib/labels";
import { problemsOf } from "@/lib/problems";

interface EditorProps {
  tutorId: string;
  /** Administrators can suspend other tutors. */
  canSuspend?: boolean;
}

export function TutorProfileEditor({ tutorId, canSuspend = false }: EditorProps) {
  const { data, error } = useQuery({
    queryKey: ["tutor-profile", tutorId],
    queryFn: () => api.tutorProfile(tutorId),
    // A background refresh must not compete with what is being typed.
    refetchOnWindowFocus: false,
  });
  if (error) return <Message tone="error">{errorMessage(error)}</Message>;
  if (!data) return <Loading />;
  return (
    <>
      <Visibility profile={data} canSuspend={canSuspend} />
      <Details key={data.id} profile={data} />
    </>
  );
}

function useProfileChange<T>(tutorId: string, change: (input: T) => Promise<TutorProfile>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: change,
    onSuccess: (profile) => {
      queryClient.setQueryData(["tutor-profile", tutorId], profile);
      return queryClient.invalidateQueries({ queryKey: ["tutors"] });
    },
  });
}

const statusHelp: Record<TutorProfile["status"], string> = {
  ACTIVE: "Everyone can open this profile. It appears in the search once a service is active.",
  HIDDEN: "Nobody can find or open this profile.",
  SUSPENDED: "An administrator suspended this profile, so nobody can find or open it.",
};

function Visibility({ profile, canSuspend }: { profile: TutorProfile; canSuspend: boolean }) {
  const { id, status, slug } = profile;
  const change = useProfileChange(id, (next: TutorProfile["status"]) =>
    api.setTutorStatus(id, next),
  );
  return (
    <Card
      title={`${profile.fullName}: ${tutorStatusLabel[status]}`}
      description={statusHelp[status]}
    >
      <div className="flex flex-wrap items-center gap-3">
        {status === "ACTIVE" && (
          <>
            <Link href={`/tutors/${slug}`} className="text-sm underline">
              View public profile
            </Link>
            <Button
              variant="outline"
              disabled={change.isPending}
              onClick={() => change.mutate("HIDDEN")}
            >
              Hide profile
            </Button>
          </>
        )}
        {(status === "HIDDEN" || (status === "SUSPENDED" && canSuspend)) && (
          <Button disabled={change.isPending} onClick={() => change.mutate("ACTIVE")}>
            {status === "HIDDEN" ? "Show profile" : "End suspension"}
          </Button>
        )}
        {canSuspend && status !== "SUSPENDED" && (
          <Button
            variant="destructive"
            disabled={change.isPending}
            onClick={() => {
              if (window.confirm("Suspend this tutor profile?")) change.mutate("SUSPENDED");
            }}
          >
            Suspend profile
          </Button>
        )}
      </div>
      {change.error && <Message tone="error">{errorMessage(change.error)}</Message>}
    </Card>
  );
}

const blankQualification: TutorProfileInput["qualifications"][number] = {
  type: "DEGREE",
  title: "",
  institution: "",
  startedOn: null,
  completedOn: null,
  isPublic: true,
};

function Details({ profile }: { profile: TutorProfile }) {
  const [draft, setDraft] = useState(() => ({
    headline: profile.headline ?? "",
    biography: profile.biography ?? "",
    languagesTaught: profile.languagesTaught,
    languagesSpoken: profile.languagesSpoken,
    specializationIds: profile.specializationIds,
    experienceYears: profile.experienceYears,
    methodology: profile.methodology ?? "",
    qualifications: profile.qualifications,
  }));
  const [checked, setChecked] = useState(false);
  const save = useProfileChange(profile.id, (input: TutorProfileInput) =>
    api.saveTutorProfile(profile.id, input),
  );
  const result = tutorProfileSchema.safeParse(draft);
  const problems = checked ? problemsOf(result.error) : {};
  const set = (changes: Partial<typeof draft>) => {
    save.reset();
    setDraft((current) => ({ ...current, ...changes }));
  };
  const submit = () => {
    setChecked(true);
    if (result.success) save.mutate(result.data);
  };

  return (
    <Card
      title="Public details"
      description="Your name, picture, city and country come from the Profile page."
    >
      <div className="grid gap-6">
        <InputField
          label="Headline (optional)"
          maxLength={120}
          value={draft.headline}
          error={problems.headline}
          onChange={(event) => set({ headline: event.target.value })}
        />
        <TextAreaField
          label="Biography"
          maxLength={5000}
          value={draft.biography}
          error={problems.biography}
          onChange={(event) => set({ biography: event.target.value })}
        />
        <ProfileSuggestion
          current={{
            headline: draft.headline,
            biography: draft.biography,
            methodology: draft.methodology,
          }}
          onAccept={set}
        />
        <TeachingFields value={draft} problem={(path) => problems[path]} onChange={set} />
        <QualificationFields
          items={draft.qualifications}
          blank={blankQualification}
          problem={(path) => problems[path ? `qualifications.${path}` : "qualifications"]}
          onChange={(qualifications) => set({ qualifications })}
          extra={(item, update) => (
            <label className="flex items-center gap-2 self-end text-sm">
              <input
                type="checkbox"
                checked={item.isPublic}
                onChange={(event) => update({ isPublic: event.target.checked })}
              />
              Show on the public profile
            </label>
          )}
        />
        {Object.keys(problems).length > 0 && (
          <Message tone="error">Some information is missing. Check the fields above.</Message>
        )}
        {save.error && <Message tone="error">{errorMessage(save.error)}</Message>}
        {save.isSuccess && <Message tone="success">Tutor profile saved.</Message>}
        <Button className="justify-self-start" disabled={save.isPending} onClick={submit}>
          Save tutor profile
        </Button>
      </div>
    </Card>
  );
}
