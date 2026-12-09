import { QueryCache, QueryClient } from "@tanstack/react-query";
import { captureException } from "@/lib/monitoring";
import { isRetryableQueryError } from "@/lib/utils";

export const queryClient = new QueryClient({
  queryCache: new QueryCache({
    onError: (error, query) => {
      captureException(error, {
        queryKeyName: String(query.queryKey[0] ?? "unknown"),
      });
    },
  }),
  defaultOptions: {
    queries: {
      staleTime: 60_000,
      gcTime: 10 * 60_000,
      retry: (failureCount, error) =>
        failureCount < 2 && isRetryableQueryError(error),
      retryDelay: (attempt) => Math.min(1000 * 2 ** attempt, 8000),
      refetchOnWindowFocus: false,
      refetchOnReconnect: true,
    },
    mutations: {
      retry: 0,
    },
  },
});
