"use client";

import { ApiError } from "@mschools/api-client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { accountKey } from "@/lib/account";
import { getSupabase } from "@/lib/supabase";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: {
            staleTime: 30_000,
            // Client errors do not fix themselves. Retry only network and server failures.
            retry: (count, error) =>
              count < 2 &&
              !(error instanceof ApiError && error.status >= 400 && error.status < 500),
          },
        },
      }),
  );

  useEffect(() => {
    const { data } = getSupabase().auth.onAuthStateChange((event) => {
      // Deferred, because Supabase holds its session lock during this callback.
      setTimeout(() => {
        if (event === "SIGNED_OUT") {
          // Nothing of the previous user may remain on screen or in memory.
          queryClient.removeQueries({ predicate: ({ queryKey }) => queryKey[0] !== accountKey[0] });
          queryClient.setQueryData(accountKey, { state: "signed-out" });
        } else if (event === "SIGNED_IN") {
          void queryClient.invalidateQueries({ queryKey: accountKey });
        }
      });
    });
    return () => data.subscription.unsubscribe();
  }, [queryClient]);

  return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
}
