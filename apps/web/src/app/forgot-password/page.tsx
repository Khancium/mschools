"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthPage } from "@/components/auth-page";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/field";
import { Message } from "@/components/ui/message";
import { getSupabase } from "@/lib/supabase";

const schema = z.object({ email: z.email("Enter your email address") });

export default function ForgotPasswordPage() {
  const { register, handleSubmit, setError, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: "" },
  });
  const { errors, isSubmitting, isSubmitSuccessful } = formState;

  const submit = handleSubmit(async ({ email }) => {
    const { error } = await getSupabase().auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/reset-password`,
    });
    if (error) setError("root", { message: error.message });
  });

  return (
    <AuthPage title="Reset your password">
      {isSubmitSuccessful ? (
        <Message tone="success">
          If an account uses that email, we sent it a link to choose a new password.
        </Message>
      ) : (
        <form onSubmit={submit} noValidate className="grid gap-4">
          <InputField
            label="Email"
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...register("email")}
          />
          {errors.root && <Message tone="error">{errors.root.message}</Message>}
          <Button type="submit" disabled={isSubmitting}>
            Send link
          </Button>
        </form>
      )}
      <Link href="/login" className="text-sm underline">
        Back to sign in
      </Link>
    </AuthPage>
  );
}
