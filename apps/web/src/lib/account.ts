import { ApiError } from "@mschools/api-client";
import type { CurrentAccount } from "@mschools/types";
import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { getSupabase } from "./supabase";

export type AccountState =
  | { state: "signed-out" | "unregistered" | "inactive" }
  | { state: "ready"; account: CurrentAccount };

export const accountKey = ["account"] as const;

async function loadAccount(): Promise<AccountState> {
  const { data } = await getSupabase().auth.getSession();
  if (!data.session) return { state: "signed-out" };
  try {
    return { state: "ready", account: await api.me() };
  } catch (error) {
    if (error instanceof ApiError) {
      if (error.code === "ACCOUNT_NOT_REGISTERED") return { state: "unregistered" };
      if (error.code === "ACCOUNT_INACTIVE") return { state: "inactive" };
      if (error.status === 401) {
        await getSupabase().auth.signOut({ scope: "local" });
        return { state: "signed-out" };
      }
    }
    throw error;
  }
}

export const useAccount = () => useQuery({ queryKey: accountKey, queryFn: loadAccount });

export const signOut = () => getSupabase().auth.signOut({ scope: "local" });
