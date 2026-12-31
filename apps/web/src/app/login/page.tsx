"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthPage } from "@/components/auth-page";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/field";
import { Message } from "@/components/ui/message";
import { accountKey } from "@/lib/account";
import { getSupabase } from "@/lib/supabase";

const schema = z.object({
  email: z.email("Enter your email address"),
  password: z.string().min(1, "Enter your password"),
});

export default function LoginPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { register, handleSubmit, setError, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { email: "", password: "" },
  });
  const { errors, isSubmitting } = formState;

  const submit = handleSubmit(async (values) => {
    const { error } = await getSupabase().auth.signInWithPassword(values);
    if (error) return setError("root", { message: error.message });
    // Drop the cached signed-out state, so the dashboard does not send the user back here.
    queryClient.removeQueries({ queryKey: accountKey });
    router.replace("/dashboard");
  });

  return (
    <AuthPage title="Sign in">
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
          autoComplete="current-password"
          error={errors.password?.message}
          {...register("password")}
        />
        {errors.root && <Message tone="error">{errors.root.message}</Message>}
        <Button type="submit" disabled={isSubmitting}>
          Sign in
        </Button>
      </form>
      <div className="flex justify-between text-sm">
        <Link href="/register" className="underline">
          Create account
        </Link>
        <Link href="/forgot-password" className="underline">
          Forgot password?
        </Link>
      </div>
    </AuthPage>
  );
}
