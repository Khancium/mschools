"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { passwordSchema } from "@mschools/validation";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { AuthPage } from "@/components/auth-page";
import { Button } from "@/components/ui/button";
import { InputField } from "@/components/ui/field";
import { Loading, Message } from "@/components/ui/message";
import { useAccount } from "@/lib/account";
import { getSupabase } from "@/lib/supabase";

const schema = z.object({ password: passwordSchema });

/** The emailed link signs the user in, which allows a new password to be set. */
export default function ResetPasswordPage() {
  const router = useRouter();
  const { data } = useAccount();
  const { register, handleSubmit, setError, formState } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { password: "" },
  });
  const { errors, isSubmitting } = formState;

  const submit = handleSubmit(async ({ password }) => {
    const { error } = await getSupabase().auth.updateUser({ password });
    if (error) return setError("root", { message: error.message });
    router.replace("/dashboard");
  });

  return (
    <AuthPage title="Choose a new password">
      {!data && <Loading />}
      {data?.state === "signed-out" && (
        <>
          <Message tone="error">This link is invalid or has expired.</Message>
          <Link href="/forgot-password" className="text-sm underline">
            Request a new link
          </Link>
        </>
      )}
      {data && data.state !== "signed-out" && (
        <form onSubmit={submit} noValidate className="grid gap-4">
          <InputField
            label="New password"
            type="password"
            autoComplete="new-password"
            error={errors.password?.message}
            {...register("password")}
          />
          {errors.root && <Message tone="error">{errors.root.message}</Message>}
          <Button type="submit" disabled={isSubmitting}>
            Save password
          </Button>
        </form>
      )}
    </AuthPage>
  );
}
