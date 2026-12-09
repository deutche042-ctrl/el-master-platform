import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { data } from "@/lib/data";
import type { CourseFilters } from "@/types/api";

export const queryKeys = {
  courses: (filters?: CourseFilters) => ["courses", filters ?? {}] as const,
  courseStats: ["course-stats"] as const,
  course: (courseId: string) => ["course", courseId] as const,
  enrollments: (userId: string) => ["enrollments", userId] as const,
  lapsedEnrollments: (userId: string) => ["lapsed-enrollments", userId] as const,
  progress: (userId: string) => ["progress", userId] as const,
  attempts: (userId: string) => ["attempts", userId] as const,
  leaderboard: (grade?: number) => ["leaderboard", grade ?? "all"] as const,
  lesson: (lessonId: string) => ["lesson", lessonId] as const,
  quizSession: (quizId: string) => ["quiz-session", quizId] as const,
  adminCourses: ["admin-courses"] as const,
  adminCodes: ["admin-codes"] as const,
  adminStudents: ["admin-students"] as const,
  adminStudent: (userId: string) => ["admin-student", userId] as const,
  adminOverview: ["admin-overview"] as const,
  adminContentGaps: ["admin-content-gaps"] as const,
  adminQuizzes: ["admin-quizzes"] as const,
  adminQuestions: (quizId: string) => ["admin-questions", quizId] as const,
};

export function useCourses(filters?: CourseFilters, options?: { enabled?: boolean }) {
  return useQuery({
    queryKey: queryKeys.courses(filters),
    queryFn: () => data.listCourses(filters),
    enabled: options?.enabled ?? true,
    refetchOnMount: "always",
    staleTime: 30_000,
  });
}

export function useCourseStats() {
  return useQuery({
    queryKey: queryKeys.courseStats,
    queryFn: () => data.listCourseStats(),
    refetchOnMount: "always",
    staleTime: 30_000,
  });
}

export function useCourseDetail(courseId: string | undefined, userId: string | null) {
  return useQuery({
    queryKey: [...queryKeys.course(courseId ?? ""), userId],
    queryFn: () => data.getCourseDetail(courseId as string, userId),
    enabled: Boolean(courseId),
  });
}

export function useMyEnrollments(userId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.enrollments(userId ?? ""),
    queryFn: () => data.getMyEnrollments(userId as string),
    enabled: Boolean(userId),
  });
}

export function useMyLapsedEnrollments(userId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.lapsedEnrollments(userId ?? ""),
    queryFn: () => data.getMyLapsedEnrollments(userId as string),
    enabled: Boolean(userId),
  });
}

export function useMyProgress(userId: string | undefined) {  return useQuery({
    queryKey: queryKeys.progress(userId ?? ""),
    queryFn: () => data.getMyProgress(userId as string),
    enabled: Boolean(userId),
  });
}

export function useMyAttempts(userId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.attempts(userId ?? ""),
    queryFn: () => data.getMyAttempts(userId as string),
    enabled: Boolean(userId),
  });
}

export function useLeaderboard(grade?: number) {
  return useQuery({
    queryKey: queryKeys.leaderboard(grade),
    queryFn: () => data.getLeaderboard(grade),
  });
}

export function useLessonBundle(lessonId: string | undefined) {
  return useQuery({
    queryKey: queryKeys.lesson(lessonId ?? ""),
    queryFn: () => data.getLessonBundle(lessonId as string),
    enabled: Boolean(lessonId),
  });
}

export function useQuizSession(quizId: string, enabled = true) {
  return useQuery({
    queryKey: queryKeys.quizSession(quizId),
    queryFn: () => data.startQuizSession(quizId),
    enabled: Boolean(quizId) && enabled,
    staleTime: 0,
    gcTime: 60_000,
    retry: false,
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
  });
}

export function useRedeemCode() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (code: string) => data.redeemCode(code),
    onSuccess: (result) => {
      if (!result.success) return;
      void queryClient.invalidateQueries({ queryKey: ["enrollments"] });
      void queryClient.invalidateQueries({ queryKey: ["courses"] });
      void queryClient.invalidateQueries({ queryKey: ["course"] });
      void queryClient.invalidateQueries({ queryKey: ["progress"] });
    },
  });
}

export function useSubmitAttempt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      sessionId: string;
      answers: Record<string, number | null>;
    }) => data.submitQuizAttempt(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["attempts"] });
      void queryClient.invalidateQueries({ queryKey: ["leaderboard"] });
    },
  });
}

export function useSaveProgress() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: {
      lesson_id: string;
      completed: boolean;
      last_position_seconds: number;
    }) => data.saveProgress(input),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["progress"] });
    },
  });
}
