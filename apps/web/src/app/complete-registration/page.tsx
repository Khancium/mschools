"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { ApiError } from "@mschools/api-client";
import type { Language } from "@mschools/types";
import { type RegisterAccountInput, registerAccountSchema } from "@mschools/validation";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { useForm } from "react-hook-form";
import { AuthPage } from "@/components/auth-page";
import { PersonalFields } from "@/components/personal-fields";
import { Button } from "@/components/ui/button";
import { Loading, Message } from "@/components/ui/message";
import { accountKey, signOut, useAccount } from "@/lib/account";
import { api, errorMessage } from "@/lib/api";
import { localTimeZone, useLanguages } from "@/lib/options";
import { getSupabase } from "@/lib/supabase";

/** Details entered on the registration page, if there are any. */
async function savedRegistration(): Promise<RegisterAccountInput | null> {
  const { data } = await getSupabase().auth.getSession();
  const saved = registerAccountSchema.safeParse(data.session?.user.user_metadata.registration);
  return saved.success ? saved.data : null;
}

export default function CompleteRegistrationPage() {
  const router = useRouter();
  const account = useAccount();
  const state = account.data?.state;
  const languages = useLanguages();
  const saved = useQuery({
    queryKey: ["saved-registration"],
    queryFn: savedRegistration,
    enabled: state === "unregistered",
  });

  useEffect(() => {
    if (state === "signed-out") router.replace("/login");
    if (state === "ready" || state === "inactive") router.replace("/dashboard");
  }, [state, router]);

  const error = account.error ?? languages.error ?? saved.error;
  return (
    <AuthPage title="Finish creating your account">
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      {state === "unregistered" && languages.data && saved.data !== undefined ? (
        <CompleteForm languages={languages.data} saved={saved.data} />
      ) : (
        !error && <Loading />
      )}
    </AuthPage>
  );
}

function CompleteForm({
  languages,
  saved,
}: {
  languages: Language[];
  saved: RegisterAccountInput | null;
}) {
  const queryClient = useQueryClient();
  const { mutate, error, isPending } = useMutation({
    mutationFn: async (values: RegisterAccountInput) => {
      try {
        await api.register(values);
      } catch (failure) {
        // Another tab finished first.
        if (!(failure instanceof ApiError && failure.code === "ALREADY_REGISTERED")) throw failure;
      }
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: accountKey }),
  });
  const { register, handleSubmit, formState } = useForm({
    resolver: zodResolver(registerAccountSchema),
    defaultValues: saved ?? {
      fullName: "",
      countryCode: "",
      preferredLanguage: "en",
      timeZone: localTimeZone(),
    },
  });

  // Everything was entered at registration, so there is nothing left to ask.
  const submitted = useRef(false);
  useEffect(() => {
    if (!saved || submitted.current) return;
    submitted.current = true;
    mutate(saved);
  }, [saved, mutate]);

  if (saved && !error) return <Loading />;
  return (
    <form onSubmit={handleSubmit((values) => mutate(values))} noValidate className="grid gap-4">
      <PersonalFields register={register} errors={formState.errors} languages={languages} />
      {error && <Message tone="error">{errorMessage(error)}</Message>}
      <Button type="submit" disabled={isPending}>
        Finish
      </Button>
      <Button variant="ghost" onClick={() => void signOut()}>
        Sign out
      </Button>
    </form>
  );
}
