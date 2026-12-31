import { useQuery } from "@tanstack/react-query";
import { useAccount } from "./account";
import { api } from "./api";

/** AI assistance is optional: without it, pages leave these parts out. */
export function useAiEnabled() {
  const { data: account } = useAccount();
  const { data } = useQuery({
    queryKey: ["ai-status"],
    queryFn: api.ai.status,
    enabled: account?.state === "ready",
    staleTime: Infinity,
  });
  return data?.isEnabled ?? false;
}
