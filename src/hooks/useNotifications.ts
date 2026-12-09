import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { data } from "@/lib/data";

export const notificationKeys = {
  all: (userId: string) => ["notifications", userId] as const,
};

export function useNotifications(userId: string | undefined) {
  return useQuery({
    queryKey: notificationKeys.all(userId ?? ""),
    queryFn: () => data.getMyNotifications(userId as string),
    enabled: Boolean(userId),
    staleTime: 20_000,
  });
}

export function useMarkNotificationRead(userId: string | undefined) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (notificationId: string) =>
      data.markNotificationRead(notificationId),
    onSuccess: () => {
      void queryClient.invalidateQueries({
        queryKey: notificationKeys.all(userId ?? ""),
      });
    },
  });
}
