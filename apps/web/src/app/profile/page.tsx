"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import type { CurrentAccount, Language, Profile } from "@mschools/types";
import { passwordSchema, profileSchema } from "@mschools/validation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AccountArea } from "@/components/account-area";
import { Avatar } from "@/components/avatar";
import { EmailPreferencesCard } from "@/components/email-preferences";
import { FileButton } from "@/components/file-button";
import { PersonalFields } from "@/components/personal-fields";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { InputField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { signOut } from "@/lib/account";
import { api, errorMessage } from "@/lib/api";
import { toAvatar } from "@/lib/avatar";
import { useLanguages } from "@/lib/options";
import { getSupabase } from "@/lib/supabase";

const profileKey = ["profile"];

export default function ProfilePage() {
  return (
    <AccountArea title="Profile">
      {(account) => (
        <>
          <Picture />
          <Details account={account} />
          <EmailPreferencesCard />
          <ChangePassword email={account.email} />
          <DeleteAccount />
        </>
      )}
    </AccountArea>
  );
}

function Picture() {
  const queryClient = useQueryClient();
  const profile = useQuery({ queryKey: profileKey, queryFn: api.profile });
  const onSuccess = (saved: Profile) => queryClient.setQueryData(profileKey, saved);
  const upload = useMutation({
    mutationFn: async (file: File) => api.setAvatar(await toAvatar(file)),
    onSuccess,
  });
  const remove = useMutation({ mutationFn: api.removeAvatar, onSuccess });
  const error = upload.error ?? remove.error;
  const url = profile.data?.avatarUrl;
  const isPending = upload.isPending || remove.isPending;
  return (
    <Card title="Profile picture">
      <div className="flex flex-wrap items-center gap-4">
        <Avatar url={url} name={profile.data?.fullName ?? ""} />
        <FileButton
          label={url ? "Change picture" : "Upload picture"}
          accept="image/*"
          disabled={isPending}
          onFile={(file) => upload.mutate(file)}
        />
        {url && (
          <Button variant="ghost" disabled={isPending} onClick={() => remove.mutate()}>
            Remove
          </Button>
        )}
      </div>
      {error && <Message tone="error">{errorMessage(error)}</Message>}
    </Card>
  );
}

function Details({ account }: { account: CurrentAccount }) {
  const profile = useQuery({ queryKey: profileKey, queryFn: api.profile });
  const languages = useLanguages();
  const error = profile.error ?? languages.error;
  return (
    <Card title="Personal details" description={account.email}>
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      {profile.data && languages.data ? (
        <DetailsForm profile={profile.data} languages={languages.data} />
      ) : (
        !error && <Loading />
      )}
    </Card>
  );
}

/** The picture is saved separately and is not a form field. */
const formValues = ({ avatarUrl: _avatarUrl, ...profile }: Profile) => ({
  ...profile,
  countryCode: profile.countryCode ?? "",
});

const blankAsNull = { setValueAs: (value: string | null) => value?.trim() || null };

function DetailsForm({ profile, languages }: { profile: Profile; languages: Language[] }) {
  const queryClient = useQueryClient();
  const { register, handleSubmit, formState, reset } = useForm({
    resolver: zodResolver(profileSchema),
    defaultValues: formValues(profile),
  });
  const { errors, isDirty } = formState;
  const save = useMutation({
    mutationFn: api.updateProfile,
    onSuccess: (saved) => {
      queryClient.setQueryData(profileKey, saved);
      reset(formValues(saved));
    },
  });
  return (
    <form
      onSubmit={handleSubmit((values) => save.mutate(values))}
      noValidate
      className="grid gap-4 sm:grid-cols-2"
    >
      <PersonalFields
        register={register}
        errors={errors}
        languages={languages}
        savedTimeZone={profile.timeZone}
      />
      <InputField
        label="City (optional)"
        autoComplete="address-level2"
        error={errors.city?.message}
        {...register("city", blankAsNull)}
      />
      <InputField
        label="Phone (optional)"
        type="tel"
        autoComplete="tel"
        error={errors.phone?.message}
        {...register("phone", blankAsNull)}
      />
      <div className="grid gap-4 sm:col-span-2 sm:justify-items-start">
        {save.error && <Message tone="error">{errorMessage(save.error)}</Message>}
        {save.isSuccess && !isDirty && <Message tone="success">Profile saved.</Message>}
        <Button type="submit" disabled={save.isPending}>
          Save changes
        </Button>
      </div>
    </form>
  );
}

const changePasswordSchema = z.object({
  current: z.string().min(1, "Enter your current password"),
  next: passwordSchema,
});

function ChangePassword({ email }: { email: string | null }) {
  const [saved, setSaved] = useState(false);
  const { register, handleSubmit, setError, reset, formState } = useForm({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { current: "", next: "" },
  });
  const { errors, isSubmitting } = formState;

  const submit = handleSubmit(async ({ current, next }) => {
    setSaved(false);
    const { auth } = getSupabase();
    // Confirms that the person at the keyboard knows the password.
    const check = await auth.signInWithPassword({ email: email ?? "", password: current });
    if (check.error) return setError("current", { message: "This password is not correct" });
    const { error } = await auth.updateUser({ password: next });
    if (error) return setError("root", { message: error.message });
    reset();
    setSaved(true);
  });

  return (
    <Card title="Password">
      <form onSubmit={submit} noValidate className="grid gap-4 sm:grid-cols-2">
        <InputField
          label="Current password"
          type="password"
          autoComplete="current-password"
          error={errors.current?.message}
          {...register("current")}
        />
        <InputField
          label="New password"
          type="password"
          autoComplete="new-password"
          error={errors.next?.message}
          {...register("next")}
        />
        <div className="grid gap-4 sm:col-span-2 sm:justify-items-start">
          {errors.root && <Message tone="error">{errors.root.message}</Message>}
          {saved && <Message tone="success">Password changed.</Message>}
          <Button type="submit" variant="outline" disabled={isSubmitting}>
            Change password
          </Button>
        </div>
      </form>
    </Card>
  );
}

function DeleteAccount() {
  const [confirmation, setConfirmation] = useState("");
  const remove = useMutation({ mutationFn: api.deleteAccount, onSuccess: signOut });
  return (
    <Card
      title="Delete account"
      description="This permanently erases your profile and any tutor application. It cannot be undone."
    >
      <div className="grid gap-4 sm:max-w-sm sm:justify-items-start">
        <InputField
          label='Type "DELETE" to confirm'
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
        />
        {remove.error && <Message tone="error">{errorMessage(remove.error)}</Message>}
        <Button
          variant="destructive"
          disabled={confirmation !== "DELETE" || remove.isPending}
          onClick={() => remove.mutate()}
        >
          Delete my account
        </Button>
      </div>
    </Card>
  );
}
