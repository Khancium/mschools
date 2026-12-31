"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { passwordSchema, registerAccountSchema } from "@mschools/validation";
import type { Language } from "@mschools/types";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthPage } from "@/components/auth-page";
import { PersonalFields } from "@/components/personal-fields";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { errorMessage } from "@/lib/api";
import { localTimeZone, useLanguages } from "@/lib/options";
import { getSupabase } from "@/lib/supabase";

const schema = registerAccountSchema.extend({
  email: z.email("Enter your email address"),
  password: passwordSchema,
});

export default function RegisterPage() {
  const languages = useLanguages();
  const [sentTo, setSentTo] = useState<string>();

  if (sentTo) {
    return (
      <AuthPage title="Check your email">
        <p role="status">
          We sent a confirmation link to <strong>{sentTo}</strong>. Open it to finish creating your
          account.
        </p>
        <Link href="/login" className="text-sm underline">
          Back to sign in
        </Link>
      </AuthPage>
    );
  }
  return (
    <AuthPage title="Create account">
      {languages.error && <Message tone="error">{errorMessage(languages.error)}</Message>}
      {languages.isPending && <Loading />}
      {languages.data && <RegisterForm languages={languages.data} onEmailSent={setSentTo} />}
      <Link href="/login" className="text-sm underline">
        Already have an account? Sign in
      </Link>
    </AuthPage>
  );
}

function RegisterForm({
  languages,
  onEmailSent,
}: {
  languages: Language[];
  onEmailSent: (email: string) => void;
}) {
  const router = useRouter();
  const { register, handleSubmit, setError, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      email: "",
      password: "",
      fullName: "",
      countryCode: "",
      preferredLanguage: "en",
      timeZone: localTimeZone(),
    },
  });
  const { errors, isSubmitting } = formState;

  const submit = handleSubmit(async ({ email, password, ...registration }) => {
    // The details wait in the sign-in profile until the email is confirmed. The
    // backend validates them again when it creates the account.
    const { data, error } = await getSupabase().auth.signUp({
      email,
      password,
      options: {
        data: { registration },
        emailRedirectTo: `${window.location.origin}/complete-registration`,
      },
    });
    if (error) return setError("root", { message: error.message });
    if (data.session) router.replace("/complete-registration");
    else onEmailSent(email);
  });

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <InputField
        label="Email"
        type="email"
        autoComplete="email"
        error={errors.email?.message}
        {...register("email")}
      />
      <InputField
        label="Password"
        type="password"
        autoComplete="new-password"
        error={errors.password?.message}
        {...register("password")}
      />
      <PersonalFields register={register} errors={errors} languages={languages} />
      {errors.root && <Message tone="error">{errors.root.message}</Message>}
      <Button type="submit" disabled={isSubmitting}>
        Create account
      </Button>
    </form>
  );
}
