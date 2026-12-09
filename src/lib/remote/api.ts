import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  AdminCodeQuery,
  AdminCodeSummary,
  PlatformApi,
} from "@/types/api";
import type {
  AccountStatus,
  AnalyticsEventInput,
  AnalyticsSummary,
  ClientErrorInput,
  CodeScope,
  AdminOverview,
  AdminContentGaps,
  AdminQuiz,
  AdminStudentDetail,
  AdminStudentPatch,
  AttemptResult,
  AuthUser,
  CourseAudienceRow,
  Course,
  CourseDetail,
  CourseStat,
  EnrollmentCode,
  EnrollmentWithCourse,
  LeaderboardEntry,
  Lesson,
  LessonBundle,
  LessonProgress,
  Module,
  Profile,
  PublicQuestion,
  Question,
  Quiz,
  QuizAttempt,
  QuizSession,
  RedeemResult,
  SignUpInput,
  SignUpResult,
  StudentSummary,
  StudentPerformanceReport,
  UserNotification,
} from "@/types/database";
import { requireClient, supabase } from "@/lib/supabase";
import { secureActivationCode, uid } from "@/lib/utils";

const TABLE_LIMIT = 1000;

function friendlyError(message: string): string {
  const text = message.toLowerCase();
  if (text.includes("quiz_not_ready"))
    return "الكويز لسه بيتجهز. جرّب تاني بعد ما الأسئلة تتضاف.";
  if (text.includes("attempt_limit_reached"))
    return "استهلكت الحد الأقصى 3 محاولات لهذا الكويز.";
  if (text.includes("quiz_session_closed"))
    return "تم تسليم المحاولة بالفعل أو انتهى وقتها.";
  if (text.includes("quiz_time_expired"))
    return "انتهى وقت الكويز قبل التسليم.";
  if (text.includes("quiz_session_not_found"))
    return "جلسة الكويز غير موجودة أو منتهية.";
  if (
    text.includes("profiles_phone_key") ||
    text.includes("profiles.phone") ||
    text.includes("phone_already_registered")
  )
    return "رقم الهاتف مسجل بالفعل. جرّب رقم تاني أو سجّل الدخول.";
  if (text.includes("user already registered") || text.includes("already registered"))
    return "البريد الإلكتروني مستخدم بالفعل. جرّب تسجيل الدخول.";
  if (text.includes("invalid login credentials"))
    return "البريد الإلكتروني أو كلمة المرور غير صحيحة.";
  if (text.includes("email not confirmed"))
    return "لازم تأكد بريدك الإلكتروني الأول من الرسالة اللي وصلتك.";
  if (text.includes("password") && text.includes("6"))
    return "كلمة المرور لازم تكون 8 أحرف على الأقل.";
  if (text.includes("account_suspended"))
    return "تم إيقاف حسابك. تواصل مع الدعم لإعادة تفعيله.";
  if (text.includes("not_authorized")) return "غير مصرح لك بهذا الإجراء.";
  if (text.includes("invalid_target")) return "الإجراء ده مش متاح على الحساب المحدد.";
  if (text.includes("student_not_found")) return "الطالب غير موجود.";
  if (text.includes("weak_password")) return "كلمة المرور لازم تكون 8 أحرف على الأقل.";
  if (text.includes("invalid_status")) return "حالة الحساب غير صحيحة.";
  if (text.includes("no_access")) return "الدرس ده مش متاح لحسابك.";
  if (text.includes("quiz_not_found")) return "الكويز غير موجود.";
  if (text.includes("not_authenticated")) return "سجّل الدخول الأول.";
  if (text.includes("invalid_grade")) return "الصف الدراسي غير صحيح.";
  if (text.includes("invalid_phone")) return "رقم الهاتف غير صحيح.";
  if (text.includes("row-level security") || text.includes("permission denied"))
    return "مش مسموح لك بالإجراء ده.";
  return "حصلت مشكلة غير متوقعة. جرّب تاني بعد لحظات.";
}

class ApiError extends Error {
  constructor(message: string) {
    super(message);
  }
}

function fail(message: string): never {
  throw new ApiError(friendlyError(message));
}

function unwrap<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) fail(result.error.message);
  return result.data;
}

function activeEnrollment(row: { status?: string; expires_at?: string | null }) {
  if (row.status && row.status !== "active") return false;
  if (row.expires_at && new Date(row.expires_at) < new Date()) return false;
  return true;
}

async function currentAuthUser(client: SupabaseClient): Promise<AuthUser | null> {
  const sessionResult = await client.auth.getSession();
  const session = sessionResult.data.session;
  if (!session?.user) return null;
  const result = await client.from("profiles").select("*").eq("id", session.user.id).maybeSingle();
  if (result.error || !result.data) return null;
  return {
    ...(result.data as Profile),
    email: session.user.email ?? "",
  };
}

export const remoteApi: PlatformApi = {
  mode: "live",

  async getCurrentUser() {
    const client = requireClient();
    const user = await currentAuthUser(client);
    if (user && user.status !== "active") {
      await client.auth.signOut({ scope: "local" });
      return null;
    }
    return user;
  },

  onAuthChange(callback) {
    const client = requireClient();
    // Never call other auth helpers inside onAuthStateChange: Supabase holds an
    // internal lock there, so we read the profile table straight from the
    // session the event carries.
    const emit = async (session: { user?: { id: string; email?: string | null } } | null) => {
      if (!session?.user) {
        callback(null);
        return;
      }
      const result = await client
        .from("profiles")
        .select("*")
        .eq("id", session.user.id)
        .maybeSingle();
      if (result.error || !result.data) {
        callback(null);
        return;
      }
      callback({
        ...(result.data as Profile),
        email: session.user.email ?? "",
      });
    };

    const { data } = client.auth.onAuthStateChange((_event, session) => {
      void emit(session);
    });
    void client.auth
      .getSession()
      .then(({ data: { session } }) => emit(session))
      .catch(() => undefined);
    return () => data.subscription.unsubscribe();
  },

  async signIn(email, password) {
    const client = requireClient();
    const result = await client.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (result.error) fail(result.error.message);
    const user = await currentAuthUser(client);
    if (!user) {
      await client.auth.signOut({ scope: "local" });
      fail("تعذّر تحميل بيانات الحساب.");
    }
    if (user.status === "suspended") {
      await client.auth.signOut({ scope: "local" });
      throw new ApiError("تم إيقاف حسابك. تواصل مع الدعم لإعادة تفعيله.");
    }
    if (user.status === "pending") {
      await client.auth.signOut({ scope: "local" });
      throw new ApiError(
        "حسابك في انتظار موافقة الإدارة. هتقدر تدخل أول ما يتم تفعيله.",
      );
    }
    return user;
  },

  async signUp(input: SignUpInput): Promise<SignUpResult> {
    const client = requireClient();
    const result = await client.auth.signUp({
      email: input.email.trim().toLowerCase(),
      password: input.password,
      options: {
        data: {
          full_name: input.full_name.trim(),
          phone: input.phone.trim(),
          grade_level: input.grade_level,
        },
      },
    });
    if (result.error) fail(result.error.message);

    // A brand-new account is unverified and pending until an admin approves
    // it, so never keep the signup session open.
    if (result.data.session) await client.auth.signOut({ scope: "local" });

    return {
      user: null,
      needsEmailConfirmation: !result.data.session,
      needsApproval: true,
    };
  },

  async signOut() {
    const client = requireClient();
    await client.auth.signOut({ scope: "local" });
  },

  async updatePassword(password) {
    const client = requireClient();
    const result = await client.auth.updateUser({ password });
    if (result.error) fail(result.error.message);
    await client.auth.signOut({ scope: "others" });
  },

  async updateProfile(patch) {
    const client = requireClient();
    const result = await client.rpc("update_my_profile", {
      p_full_name: patch.full_name ?? null,
      p_phone: patch.phone ?? null,
      p_grade_level: patch.grade_level ?? null,
    });
    if (result.error) fail(result.error.message);
    const user = await currentAuthUser(client);
    if (!user) fail("تعذّر تحديث البيانات.");
    return user;
  },

  async setActiveSession(_profileId, sessionId) {
    const client = requireClient();
    const result = await client.rpc("set_active_session", { p_session_id: sessionId });
    if (result.error) fail(result.error.message);
  },

  subscribeSession(profileId, callback) {
    const client = supabase;
    if (!client) return () => {};
    const channel = client
      .channel(`profile-session-${profileId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: `id=eq.${profileId}`,
        },
        (payload) => {
          const row = payload.new as { active_session_id?: string | null };
          callback(row.active_session_id ?? null);
        },
      )
      .subscribe();
    return () => {
      void client.removeChannel(channel);
    };
  },

  async listCourses(filters) {
    const client = requireClient();
    let query = client.from("courses").select("*");
    if (!filters?.includeUnpublished) query = query.eq("is_published", true);
    if (filters?.grade) query = query.eq("grade_level", filters.grade);
    if (filters?.type) query = query.eq("course_type", filters.type);
    const result = await query.order("sort_order", { ascending: true });
    return unwrap(result) as Course[];
  },

  async listCourseStats() {
    const client = requireClient();
    const result = await client.rpc("get_course_stats");
    return unwrap(result) as CourseStat[];
  },

  async getCourseDetail(courseId, userId): Promise<CourseDetail | null> {
    const client = requireClient();
    const courseResult = await client
      .from("courses")
      .select("*")
      .eq("id", courseId)
      .maybeSingle();
    if (courseResult.error) fail(courseResult.error.message);
    if (!courseResult.data) return null;
    const course = courseResult.data as Course;

    const outlineResult = await client.rpc("get_course_outline", {
      p_course_id: courseId,
    });
    if (outlineResult.error) fail(outlineResult.error.message);

    const outline = (outlineResult.data ?? { modules: [], stats: {} }) as {
      modules?: CourseDetail["modules"];
      stats?: { total_lessons?: number; total_minutes?: number };
      blocked?: boolean;
      blocked_reason?: string | null;
    };

    let enrolled = false;
    let isAdmin = false;
    if (userId) {
      const enrollment = await client
        .from("enrollments")
        .select("status, expires_at")
        .eq("user_id", userId)
        .eq("course_id", courseId)
        .eq("status", "active")
        .maybeSingle();
      enrolled = Boolean(enrollment.data && activeEnrollment(enrollment.data));
      if (!enrolled) {
        const grant = await client
          .from("grade_grants")
          .select("grade_level, term")
          .eq("user_id", userId)
          .eq("grade_level", course.grade_level);
        const revoked = await client
          .from("enrollments")
          .select("status")
          .eq("user_id", userId)
          .eq("course_id", courseId)
          .eq("status", "revoked")
          .maybeSingle();
        enrolled =
          !revoked.data &&
          Boolean(grant.data?.some((row) => row.term === 0 || row.term === course.term));
      }
      const profile = await client
        .from("profiles")
        .select("role")
        .eq("id", userId)
        .maybeSingle();
      isAdmin = profile.data?.role === "admin";
    }

    return {
      ...course,
      modules: outline.modules ?? [],
      enrolled,
      has_access: course.is_free || enrolled || isAdmin,
      is_admin: isAdmin,
      blocked: outline.blocked ?? false,
      blocked_reason: outline.blocked_reason ?? null,
      stats: {
        total_lessons: outline.stats?.total_lessons ?? 0,
        total_minutes: outline.stats?.total_minutes ?? 0,
      },
    };
  },

  async getMyEnrollments(userId): Promise<EnrollmentWithCourse[]> {
    const client = requireClient();
    const result = await client
      .from("enrollments")
      .select("*, course:courses(*)")
      .eq("user_id", userId)
      .eq("status", "active")
      .order("enrolled_at", { ascending: false });
    const rows = unwrap(result) as Array<EnrollmentWithCourse & { course: Course | null }>;
    return rows
      .filter((row) => row.course && activeEnrollment(row))
      .map((row) => ({ ...row, course: row.course as Course }));
  },

  async getMyLapsedEnrollments(userId): Promise<EnrollmentWithCourse[]> {
    const client = requireClient();
    const result = await client
      .from("enrollments")
      .select("*, course:courses(*)")
      .eq("user_id", userId)
      .order("enrolled_at", { ascending: false });
    const rows = unwrap(result) as Array<EnrollmentWithCourse & { course: Course | null }>;
    return rows
      .filter((row) => row.course && !activeEnrollment(row))
      .map((row) => ({ ...row, course: row.course as Course }));
  },

  async getEnrollment(userId, courseId) {
    const client = requireClient();
    const result = await client
      .from("enrollments")
      .select("*")
      .eq("user_id", userId)
      .eq("course_id", courseId)
      .eq("status", "active")
      .maybeSingle();
    if (result.error) fail(result.error.message);
    return (result.data as EnrollmentWithCourse | null) ?? null;
  },

  async redeemCode(code): Promise<RedeemResult> {
    const client = requireClient();
    const result = await client.rpc("redeem_code", { p_code: code.trim().toUpperCase() });
    if (result.error) return { success: false, error: "unknown" };
    const payload = result.data as {
      success?: boolean;
      scope?: RedeemResult["scope"];
      course_id?: string;
      lesson_id?: string;
      grade_level?: RedeemResult["grade_level"];
      term?: number | null;
      error?: RedeemResult["error"];
    };
    if (payload?.success) {
      return {
        success: true,
        scope: payload.scope,
        course_id: payload.course_id,
        lesson_id: payload.lesson_id,
        grade_level: payload.grade_level,
        term: payload.term,
      };
    }
    const error = payload?.error as RedeemResult["error"] | undefined;
    if (error === "suspended") return { success: false, error: "suspended" };
    if (error === "pending") return { success: false, error: "pending" };
    if (error === "disabled") return { success: false, error: "disabled" };
    if (error === "unavailable") return { success: false, error: "unavailable" };
    return { success: false, error: error ?? "unknown" };
  },

  async getLessonBundle(lessonId): Promise<LessonBundle | null> {
    const client = requireClient();
    const result = await client.rpc("get_lesson_details", { p_lesson_id: lessonId });
    if (result.error) fail(result.error.message);
    if (!result.data) return null;
    const payload = result.data as {
      lesson?: Lesson;
      course?: Course;
      module_title?: string;
      quiz?: (Quiz & { questions: PublicQuestion[] }) | null;
      progress?: LessonProgress | null;
    };
    if (!payload.lesson || !payload.course) return null;
    return {
      lesson: payload.lesson,
      course: payload.course,
      module_title: payload.module_title ?? "",
      quiz: payload.quiz ?? null,
      progress: payload.progress ?? null,
    } satisfies LessonBundle;
  },

  async getMyProgress(userId) {
    const client = requireClient();
    const result = await client
      .from("lesson_progress")
      .select("*")
      .eq("user_id", userId);
    return unwrap(result) as LessonProgress[];
  },

  async saveProgress(input) {
    const client = requireClient();
    const result = await client.rpc("save_lesson_progress", {
      p_lesson_id: input.lesson_id,
      p_completed: input.completed,
      p_position: input.last_position_seconds,
    });
    if (result.error) fail(result.error.message);
    return result.data as LessonProgress;
  },

  async getMyAttempts(userId) {
    const client = requireClient();
    const result = await client
      .from("quiz_attempts")
      .select("*")
      .eq("user_id", userId)
      .order("completed_at", { ascending: false });
    return unwrap(result) as QuizAttempt[];
  },

  async startQuizSession(quizId): Promise<QuizSession> {
    const client = requireClient();
    const result = await client.rpc("start_quiz_session", {
      p_quiz_id: quizId,
    });
    if (result.error) fail(result.error.message);
    const payload = result.data as QuizSession | null;
    if (!payload?.id) fail("تعذّر بدء جلسة الكويز.");
    return payload as QuizSession;
  },

  async submitQuizAttempt(input): Promise<AttemptResult> {
    const client = requireClient();
    const result = await client.rpc("submit_quiz_session_attempt", {
      p_session_id: input.sessionId,
      p_answers: input.answers,
    });
    if (result.error) fail(result.error.message);
    const payload = result.data as AttemptResult | null;
    if (!payload?.attempt) fail("تعذّر تسجيل المحاولة.");
    return payload as AttemptResult;
  },

  async recordAnalyticsEvent(input: AnalyticsEventInput) {
    const client = requireClient();
    await client.from("analytics_events").insert({
      event_name: input.event_name,
      anonymous_id: input.anonymous_id,
      path: input.path,
      metadata: input.metadata ?? {},
    });
  },

  async getMyNotifications(userId): Promise<UserNotification[]> {
    const client = requireClient();
    const result = await client
      .from("user_notifications")
      .select("*")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20);
    return unwrap(result) as UserNotification[];
  },

  async markNotificationRead(notificationId) {
    const client = requireClient();
    const result = await client.rpc("mark_notification_read", {
      p_notification_id: notificationId,
    });
    if (result.error) fail(result.error.message);
  },

  async recordClientError(input: ClientErrorInput) {
    const client = requireClient();
    await client.from("client_error_events").insert({
      message: input.message.slice(0, 2000),
      stack: input.stack?.slice(0, 12000) ?? null,
      path: (input.path ?? window.location.pathname).slice(0, 500),
      context: input.context ?? {},
    });
  },

  async getLeaderboard(grade?: number): Promise<LeaderboardEntry[]> {
    const client = requireClient();
    const result = await client.rpc("get_leaderboard", {
      p_grade: grade ?? null,
    });
    if (result.error) fail(result.error.message);
    return (result.data ?? []) as LeaderboardEntry[];
  },

  async adminListCourses() {
    const client = requireClient();
    const result = await client
      .from("courses")
      .select("*")
      .order("grade_level", { ascending: true })
      .order("sort_order", { ascending: true });
    return unwrap(result) as Course[];
  },

  async adminSaveCourse(input) {
    const client = requireClient();
    if (input.id) {
      const { id, created_at: _created, ...rest } = input as Course;
      const result = await client
        .from("courses")
        .update(rest)
        .eq("id", id)
        .select("*")
        .single();
      return unwrap(result) as Course;
    }
    const result = await client
      .from("courses")
      .insert({
        title: input.title ?? "كورس جديد",
        description: input.description ?? "",
        grade_level: input.grade_level ?? 1,
        course_type: input.course_type ?? "unit",
        thumbnail_url: input.thumbnail_url ?? null,
        is_free: input.is_free ?? false,
        is_published: input.is_published ?? true,
        term: input.term ?? null,
        sort_order: input.sort_order ?? 0,
      })
      .select("*")
      .single();
    return unwrap(result) as Course;
  },

  async adminDeleteCourse(courseId) {
    const client = requireClient();
    const [enrollments, attempts] = await Promise.all([
      client
        .from("enrollments")
        .select("id", { count: "exact", head: true })
        .eq("course_id", courseId),
      client
        .from("quiz_attempts")
        .select("id, quizzes!inner(lesson_id, lessons!inner(module_id, modules!inner(course_id)))", {
          count: "exact",
          head: true,
        })
        .eq("quizzes.lessons.modules.course_id", courseId),
    ]);
    if (enrollments.error) fail(enrollments.error.message);
    if (attempts.error) fail(attempts.error.message);
    const codes = await client
      .from("enrollment_codes")
      .select("id", { count: "exact", head: true })
      .eq("course_id", courseId);
    if (codes.error) fail(codes.error.message);
    const modulesResult = await client
      .from("modules")
      .select("id")
      .eq("course_id", courseId);
    if (modulesResult.error) fail(modulesResult.error.message);
    const moduleIds = (modulesResult.data ?? []).map((row) => row.id as string);
    if (moduleIds.length) {
      const lessonsResult = await client
        .from("lessons")
        .select("id")
        .in("module_id", moduleIds);
      if (lessonsResult.error) fail(lessonsResult.error.message);
      await assertLessonHasNoStudentData(
        client,
        (lessonsResult.data ?? []).map((row) => row.id as string),
      );
    }
    const blocked = (enrollments.count ?? 0) + (attempts.count ?? 0) + (codes.count ?? 0);
    if (blocked > 0) {
      throw new ApiError(
        "الكورس فيه اشتراكات أو محاولات طلاب. أخفيه بدل حذفه أو احذف بياناته أولًا.",
      );
    }
    const result = await client.from("courses").delete().eq("id", courseId);
    if (result.error) fail(result.error.message);
  },

  async adminGetCourseContent(courseId) {
    const client = requireClient();
    const modulesResult = await client
      .from("modules")
      .select("*")
      .eq("course_id", courseId)
      .order("sort_order", { ascending: true });
    const modules = unwrap(modulesResult) as Module[];
    if (modules.length === 0) return [];

    const lessonsResult = await client
      .from("lessons")
      .select("*")
      .in(
        "module_id",
        modules.map((module) => module.id),
      )
      .order("sort_order", { ascending: true });
    const lessons = unwrap(lessonsResult) as Lesson[];

    return modules.map((module) => ({
      ...module,
      lessons: lessons.filter((lesson) => lesson.module_id === module.id),
    }));
  },

  async adminSaveModule(input) {
    const client = requireClient();
    if (input.id) {
      const result = await client
        .from("modules")
        .update({ title: input.title, sort_order: input.sort_order })
        .eq("id", input.id)
        .select("*")
        .single();
      return unwrap(result) as Module;
    }
    if (!input.course_id) throw new ApiError("اختر الكورس أولًا.");
    const result = await client
      .from("modules")
      .insert({
        course_id: input.course_id,
        title: input.title ?? "وحدة جديدة",
        sort_order: input.sort_order ?? 0,
      })
      .select("*")
      .single();
    return unwrap(result) as Module;
  },

  async adminDeleteModule(moduleId) {
    const client = requireClient();
    const lessons = await client.from("lessons").select("id").eq("module_id", moduleId);
    if (lessons.error) fail(lessons.error.message);
    await assertLessonHasNoStudentData(
      client,
      (lessons.data ?? []).map((row) => row.id as string),
    );
    const result = await client.from("modules").delete().eq("id", moduleId);
    if (result.error) fail(result.error.message);
  },

  async adminSaveLesson(input) {
    const client = requireClient();
    if (input.id) {
      const result = await client
        .from("lessons")
        .update({
          title: input.title,
          lesson_type: input.lesson_type,
          video_provider: input.video_provider,
          video_ref: input.video_ref,
          pdf_url: input.pdf_url,
          duration_minutes: input.duration_minutes,
          is_free_preview: input.is_free_preview,
          sort_order: input.sort_order,
        })
        .eq("id", input.id)
        .select("*")
        .single();
      return unwrap(result) as Lesson;
    }
    if (!input.module_id) throw new ApiError("اختر الوحدة أولًا.");
    const result = await client
      .from("lessons")
      .insert({
        module_id: input.module_id,
        title: input.title ?? "درس جديد",
        lesson_type: input.lesson_type ?? "explanation",
        video_provider: input.video_provider ?? "r2",
        video_ref: input.video_ref ?? null,
        pdf_url: input.pdf_url ?? null,
        duration_minutes: input.duration_minutes ?? 20,
        is_free_preview: input.is_free_preview ?? false,
        sort_order: input.sort_order ?? 0,
      })
      .select("*")
      .single();
    return unwrap(result) as Lesson;
  },

  async adminDeleteLesson(lessonId) {
    const client = requireClient();
    await assertLessonHasNoStudentData(client, [lessonId]);
    const result = await client.from("lessons").delete().eq("id", lessonId);
    if (result.error) fail(result.error.message);
  },

  async adminListCodes(query: AdminCodeQuery = {}) {
    const client = requireClient();
    const page = Math.max(1, Math.floor(query.page ?? 1));
    const pageSize = Math.min(100, Math.max(1, Math.floor(query.pageSize ?? 50)));
    let request = client
      .from("enrollment_codes")
      .select(
        "*, course:courses(title), lesson:lessons(title), used_profile:profiles!enrollment_codes_used_by_fkey(full_name)",
        { count: "exact" },
      )
      .order("created_at", { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);
    if (query.scope && query.scope !== "all") {
      request = request.eq("scope", query.scope);
    }
    const now = new Date().toISOString();
    if (query.status === "used") request = request.eq("is_used", true);
    if (query.status === "disabled") {
      request = request.eq("is_used", false).eq("is_active", false);
    }
    if (query.status === "available") {
      request = request
        .eq("is_used", false)
        .eq("is_active", true)
        .or(`expires_at.is.null,expires_at.gt.${now}`);
    }
    if (query.status === "expired") {
      request = request
        .eq("is_used", false)
        .eq("is_active", true)
        .lte("expires_at", now);
    }
    const term = query.search?.trim().replace(/[^A-Za-z0-9-]/g, "");
    if (term) {
      request = request.or(`code.ilike.%${term}%,batch_name.ilike.%${term}%`);
    }
    const result = await request;
    if (result.error) fail(result.error.message);
    const rows = unwrap(result) as Array<
      EnrollmentCode & {
        course: { title: string } | null;
        lesson: { title: string } | null;
        used_profile: { full_name: string } | null;
      }
    >;
    const items = rows.map(({ course, lesson, used_profile, ...row }) => {
      const courseTitle = course?.title ?? "—";
      const lessonTitle = lesson?.title ?? null;
      return {
        ...row,
        course_title: courseTitle,
        lesson_title: lessonTitle,
        target_label: codeTargetLabel({
          scope: row.scope,
          courseTitle,
          lessonTitle,
          gradeLevel: row.grade_level,
          term: row.term,
        }),
        used_by_name: used_profile?.full_name ?? null,
      };
    });
    return {
      items,
      total: result.count ?? items.length,
      page,
      pageSize,
    };
  },

  async adminCodesSummary(): Promise<AdminCodeSummary> {
    const client = requireClient();
    const now = new Date().toISOString();
    const count = (builder: ReturnType<typeof client.from>) =>
      builder.select("id", { count: "exact", head: true });
    const [total, available, used, disabled, expired] = await Promise.all([
      count(client.from("enrollment_codes")),
      count(client.from("enrollment_codes"))
        .eq("is_used", false)
        .eq("is_active", true)
        .or(`expires_at.is.null,expires_at.gt.${now}`),
      count(client.from("enrollment_codes")).eq("is_used", true),
      count(client.from("enrollment_codes"))
        .eq("is_used", false)
        .eq("is_active", false),
      count(client.from("enrollment_codes"))
        .eq("is_used", false)
        .eq("is_active", true)
        .lte("expires_at", now),
    ]);
    for (const result of [total, available, used, disabled, expired]) {
      if (result.error) fail(result.error.message);
    }
    return {
      total: total.count ?? 0,
      available: available.count ?? 0,
      used: used.count ?? 0,
      disabled: disabled.count ?? 0,
      expired: expired.count ?? 0,
    };
  },

  async adminGenerateCodes(input) {
    const client = requireClient();
    const quantity = Math.min(500, Math.max(1, Math.floor(input.quantity)));
    const rows: Array<Omit<EnrollmentCode, "id">> = [];
    const existing = new Set<string>();
    let guard = 0;
    while (rows.length < quantity && guard < quantity * 50) {
      guard += 1;
      const code = secureActivationCode();
      if (existing.has(code)) continue;
      existing.add(code);
      rows.push({
        code,
        course_id: input.scope === "course" ? (input.course_id ?? null) : null,
        scope: input.scope,
        lesson_id: input.scope === "lesson" ? (input.lesson_id ?? null) : null,
        grade_level:
          input.scope === "grade" || input.scope === "term"
            ? ((input.grade_level ?? null) as EnrollmentCode["grade_level"])
            : null,
        term: input.scope === "term" ? (input.term ?? null) : null,
        batch_name: input.batch_name.trim() || null,
        is_active: true,
        is_used: false,
        used_by: null,
        used_at: null,
        expires_at: input.expires_at ?? null,
        created_at: new Date().toISOString(),
      });
    }
    const result = await client.from("enrollment_codes").insert(rows).select("*");
    return unwrap(result) as EnrollmentCode[];
  },

  async adminDeleteCode(codeId) {
    const client = requireClient();
    const result = await client.from("enrollment_codes").delete().eq("id", codeId);
    if (result.error) fail(result.error.message);
  },

  async adminCourseAudience(courseId): Promise<CourseAudienceRow[]> {
    const client = requireClient();
    const result = await client.rpc("admin_course_audience", { p_course_id: courseId });
    if (result.error) fail(result.error.message);
    return (result.data ?? []) as CourseAudienceRow[];
  },

  async adminSetCourseBlock(userId, courseId, blocked, reason?: string | null) {
    const client = requireClient();
    const result = await client.rpc("admin_set_course_block", {
      p_user_id: userId,
      p_course_id: courseId,
      p_blocked: blocked,
      p_reason: reason ?? null,
    });
    if (result.error) fail(result.error.message);
  },

  async uploadCourseMedia(file, folder) {
    const client = requireClient();
    const ext = file.name.split(".").pop()?.toLowerCase() || "bin";
    const path = `${folder}/${Date.now()}-${uid("upload")}.${ext}`;
    const bucket = folder === "pdfs" ? "course-files" : "course-media";
    const upload = await client.storage.from(bucket).upload(path, file, {
      cacheControl: bucket === "course-media" ? "31536000" : "3600",
      upsert: false,
      contentType: file.type || undefined,
    });
    if (upload.error) fail(upload.error.message);
    if (bucket === "course-files") return `storage://${bucket}/${path}`;
    const { data } = client.storage.from(bucket).getPublicUrl(path);
    return data.publicUrl;
  },

  async getMediaUrl(ref) {
    if (!ref.startsWith("storage://")) {
      if (/^https:\/\//i.test(ref)) return ref;
      fail("unsupported_media");
    }
    const remainder = ref.slice("storage://".length);
    if (!remainder.startsWith("course-files/")) fail("unsupported_media");
    const path = remainder.slice("course-files/".length);
    if (!path || path.includes("..")) fail("unsupported_media");
    const client = requireClient();
    const { data, error } = await client.storage
      .from("course-files")
      .createSignedUrl(path, 3600);
    if (error || !data?.signedUrl) fail(error?.message ?? "signed_url_failed");
    return data.signedUrl;
  },

  async adminSetCodeActive(codeId, active) {
    const client = requireClient();
    const result = await client
      .from("enrollment_codes")
      .update({ is_active: active })
      .eq("id", codeId);
    if (result.error) fail(result.error.message);
  },

  async adminListStudents(): Promise<StudentSummary[]> {
    const client = requireClient();
    const profilesResult = await client
      .from("profiles")
      .select("*")
      .eq("role", "student")
      .order("created_at", { ascending: false })
      .limit(TABLE_LIMIT);
    const profiles = unwrap(profilesResult) as Profile[];

    const enrollmentsResult = await client
      .from("enrollments")
      .select("*, course:courses(*)")
      .limit(TABLE_LIMIT);
    const enrollments = unwrap(enrollmentsResult) as Array<
      EnrollmentWithCourse & { course: Course | null }
    >;

    const attemptsResult = await client
      .from("quiz_attempts")
      .select("user_id, score, total_questions")
      .limit(TABLE_LIMIT);
    const attempts = unwrap(attemptsResult) as Array<{
      user_id: string;
      score: number;
      total_questions: number;
    }>;

    const progressResult = await client
      .from("lesson_progress")
      .select("user_id, completed")
      .eq("completed", true)
      .limit(TABLE_LIMIT);
    const progress = unwrap(progressResult) as Array<{
      user_id: string;
      completed: boolean;
    }>;

    return profiles.map((profile) => {
      const userEnrollments = enrollments
        .filter((row) => row.user_id === profile.id && row.course && activeEnrollment(row))
        .map((row) => ({ ...row, course: row.course as Course }));
      const userAttempts = attempts.filter((row) => row.user_id === profile.id);
      const totalPct = userAttempts.reduce(
        (sum, attempt) =>
          sum + (attempt.total_questions ? (attempt.score / attempt.total_questions) * 100 : 0),
        0,
      );
      return {
        ...profile,
        enrollments: userEnrollments,
        attempts_count: userAttempts.length,
        average_score: Math.round(totalPct / Math.max(1, userAttempts.length)),
        completed_lessons: progress.filter((row) => row.user_id === profile.id).length,
      };
    });
  },

  async adminSearchStudents(query) {
    const client = requireClient();
    const result = await client.rpc("admin_search_students", {
      p_search: query.search?.trim() || null,
      p_grade: query.grade ?? null,
      p_status: query.status ?? null,
      p_page: query.page ?? 1,
      p_page_size: query.pageSize ?? 12,
    });
    if (result.error) fail(result.error.message);
    return (result.data ?? {
      items: [],
      total: 0,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 12,
    }) as {
      items: StudentSummary[];
      total: number;
      page: number;
      pageSize: number;
    };
  },

  async adminStudentDetail(userId): Promise<AdminStudentDetail> {
    const client = requireClient();
    const result = await client.rpc("admin_student_detail", { p_user_id: userId });
    if (result.error) fail(result.error.message);
    const payload = result.data as AdminStudentDetail | null;
    if (!payload?.profile) fail("student_not_found");
    return payload as AdminStudentDetail;
  },

  async adminStudentPerformance(userId): Promise<StudentPerformanceReport> {
    const client = requireClient();
    const result = await client.rpc("admin_student_performance", {
      p_user_id: userId,
    });
    if (result.error) fail(result.error.message);
    return (result.data ?? {
      attempts_count: 0,
      average_score: 0,
      best_score: 0,
      completed_lessons: 0,
      skills: [],
      weakest_skills: [],
    }) as StudentPerformanceReport;
  },

  async adminAnalyticsSummary(days = 30): Promise<AnalyticsSummary> {
    const client = requireClient();
    const result = await client.rpc("admin_analytics_summary", {
      p_days: days,
    });
    if (result.error) fail(result.error.message);
    return (result.data ?? {
      days,
      events: {},
      unique_visitors: 0,
      funnel: {
        visitors: 0,
        signup_started: 0,
        signup_created: 0,
        approved: 0,
        code_redeemed: 0,
        started_lesson: 0,
        submitted_quiz: 0,
      },
    }) as AnalyticsSummary;
  },

  async adminOverview(): Promise<AdminOverview> {
    const client = requireClient();
    const result = await client.rpc("admin_overview");
    if (result.error) fail(result.error.message);
    return (result.data ?? {}) as AdminOverview;
  },

  async adminContentGaps(): Promise<AdminContentGaps> {
    const client = requireClient();
    const result = await client.rpc("admin_content_gaps");
    if (result.error) fail(result.error.message);
    return (result.data ?? {}) as AdminContentGaps;
  },

  async adminApprovePendingStudents() {
    const client = requireClient();
    const result = await client.rpc("admin_approve_pending_students");
    if (result.error) fail(result.error.message);
    return Number(result.data ?? 0);
  },

  async adminSetStudentStatus(userId, status: AccountStatus, reason?: string | null) {
    const client = requireClient();
    const result = await client.rpc("admin_set_student_status", {
      p_user_id: userId,
      p_status: status,
      p_reason: reason ?? null,
    });
    if (result.error) fail(result.error.message);
  },

  async adminUpdateStudent(userId, patch: AdminStudentPatch) {
    const client = requireClient();
    const result = await client.rpc("admin_update_student", {
      p_user_id: userId,
      p_full_name: patch.full_name ?? null,
      p_phone: patch.phone ?? null,
      p_grade_level: patch.grade_level ?? null,
    });
    if (result.error) fail(result.error.message);
  },

  async adminResetStudentSession(userId) {
    const client = requireClient();
    const result = await client.rpc("admin_reset_student_session", {
      p_user_id: userId,
    });
    if (result.error) fail(result.error.message);
  },

  async adminSetStudentPassword(userId, password) {
    const client = requireClient();
    const result = await client.rpc("admin_set_student_password", {
      p_user_id: userId,
      p_password: password,
    });
    if (result.error) fail(result.error.message);
  },

  async adminSetEnrollment(userId, courseId, active) {
    const client = requireClient();
    if (active) {
      const result = await client.from("enrollments").upsert(
        {
          user_id: userId,
          course_id: courseId,
          source: "manual_admin",
          status: "active",
          enrolled_at: new Date().toISOString(),
          expires_at: null,
        },
        { onConflict: "user_id,course_id" },
      );
      if (result.error) fail(result.error.message);
    } else {
      const result = await client
        .from("enrollments")
        .update({ status: "revoked" })
        .eq("user_id", userId)
        .eq("course_id", courseId);
      if (result.error) fail(result.error.message);
    }
  },

  async adminListQuizzes(): Promise<AdminQuiz[]> {
    const client = requireClient();
    const [quizzesResult, lessonsResult, modulesResult, coursesResult, questionsResult] =
      await Promise.all([
        client.from("quizzes").select("*"),
        client.from("lessons").select("*"),
        client.from("modules").select("*"),
        client.from("courses").select("id, title"),
        client.from("questions").select("quiz_id"),
      ]);

    const quizzes = unwrap(quizzesResult) as Quiz[];
    const lessons = unwrap(lessonsResult) as Lesson[];
    const modules = unwrap(modulesResult) as Module[];
    const courses = unwrap(coursesResult) as Array<{ id: string; title: string }>;
    const questions = unwrap(questionsResult) as Array<{ quiz_id: string }>;

    return quizzes.map((quiz) => {
      const lesson = lessons.find((item) => item.id === quiz.lesson_id);
      const module = lesson
        ? modules.find((item) => item.id === lesson.module_id)
        : undefined;
      const course = module
        ? courses.find((item) => item.id === module.course_id)
        : undefined;
      return {
        ...quiz,
        lesson_title: lesson?.title ?? "—",
        course_title: course?.title ?? "—",
        question_count: questions.filter((item) => item.quiz_id === quiz.id).length,
      };
    });
  },

  async adminListQuizLessons() {
    const client = requireClient();
    const [lessonsResult, modulesResult, coursesResult, quizzesResult] = await Promise.all([
      client.from("lessons").select("*").eq("lesson_type", "quiz"),
      client.from("modules").select("*"),
      client.from("courses").select("id, title"),
      client.from("quizzes").select("lesson_id"),
    ]);
    const lessons = unwrap(lessonsResult) as Lesson[];
    const modules = unwrap(modulesResult) as Module[];
    const courses = unwrap(coursesResult) as Array<{ id: string; title: string }>;
    const quizzes = unwrap(quizzesResult) as Array<{ lesson_id: string }>;

    return lessons.map((lesson) => {
      const module = modules.find((item) => item.id === lesson.module_id);
      const course = module
        ? courses.find((item) => item.id === module.course_id)
        : undefined;
      return {
        lesson_id: lesson.id,
        title: lesson.title,
        module_title: module?.title ?? "—",
        course_title: course?.title ?? "—",
        has_quiz: quizzes.some((quiz) => quiz.lesson_id === lesson.id),
      };
    });
  },

  async adminSaveQuiz(input) {
    const client = requireClient();
    if (input.id) {
      const result = await client
        .from("quizzes")
        .update({
          title: input.title,
          time_limit_minutes: input.time_limit_minutes,
          passing_score: input.passing_score,
        })
        .eq("id", input.id)
        .select("*")
        .single();
      return unwrap(result) as Quiz;
    }
    if (!input.lesson_id) throw new ApiError("اختر درس الكويز أولًا.");
    const result = await client
      .from("quizzes")
      .upsert(
        {
          lesson_id: input.lesson_id,
          title: input.title ?? "كويز جديد",
          time_limit_minutes: input.time_limit_minutes ?? 10,
          passing_score: input.passing_score ?? 60,
        },
        { onConflict: "lesson_id" },
      )
      .select("*")
      .single();
    return unwrap(result) as Quiz;
  },

  async adminListQuestions(quizId) {
    const client = requireClient();
    const result = await client
      .from("questions")
      .select("*")
      .eq("quiz_id", quizId)
      .order("sort_order", { ascending: true });
    return unwrap(result) as Question[];
  },

  async adminSaveQuestion(input) {
    const client = requireClient();
    if (input.id) {
      const result = await client
        .from("questions")
        .update({
          passage_text: input.passage_text,
          question_text: input.question_text,
          options: input.options,
          correct_index: input.correct_index,
          explanation: input.explanation,
          skill_area: input.skill_area,
          sort_order: input.sort_order,
        })
        .eq("id", input.id)
        .select("*")
        .single();
      return unwrap(result) as Question;
    }
    if (!input.quiz_id) throw new ApiError("اختر الكويز أولًا.");
    const result = await client
      .from("questions")
      .insert({
        quiz_id: input.quiz_id,
        passage_text: input.passage_text ?? null,
        question_text: input.question_text ?? "سؤال جديد",
        options: input.options ?? ["", "", "", ""],
        correct_index: input.correct_index ?? 0,
        explanation: input.explanation ?? "",
        skill_area: input.skill_area ?? "other",
        sort_order: input.sort_order ?? 0,
      })
      .select("*")
      .single();
    return unwrap(result) as Question;
  },

  async adminDeleteQuiz(quizId) {
    const client = requireClient();
    const attempts = await client
      .from("quiz_attempts")
      .select("id", { count: "exact", head: true })
      .eq("quiz_id", quizId);
    if (attempts.error) fail(attempts.error.message);
    const sessions = await client
      .from("quiz_sessions")
      .select("id", { count: "exact", head: true })
      .eq("quiz_id", quizId);
    if (sessions.error) fail(sessions.error.message);
    if ((attempts.count ?? 0) + (sessions.count ?? 0) > 0) {
      throw new ApiError("الكويز فيه محاولات طلاب. اقفله أو اتركه بدل حذفه.");
    }
    const result = await client.from("quizzes").delete().eq("id", quizId);
    if (result.error) fail(result.error.message);
  },

  async adminDeleteQuestion(questionId) {
    const client = requireClient();
    const result = await client.from("questions").delete().eq("id", questionId);
    if (result.error) fail(result.error.message);
  },
};


async function assertLessonHasNoStudentData(
  client: SupabaseClient,
  lessonIds: string[],
) {
  if (!lessonIds.length) return;
  const [progress, codes, quizzes] = await Promise.all([
    client
      .from("lesson_progress")
      .select("lesson_id", { count: "exact", head: true })
      .in("lesson_id", lessonIds),
    client
      .from("enrollment_codes")
      .select("id", { count: "exact", head: true })
      .in("lesson_id", lessonIds),
    client.from("quizzes").select("id").in("lesson_id", lessonIds),
  ]);
  if (progress.error) fail(progress.error.message);
  if (codes.error) fail(codes.error.message);
  if (quizzes.error) fail(quizzes.error.message);
  const quizIds = (quizzes.data ?? []).map((row) => row.id as string);
  let attempts = 0;
  let sessions = 0;
  if (quizIds.length) {
    const [attemptResult, sessionResult] = await Promise.all([
      client
        .from("quiz_attempts")
        .select("id", { count: "exact", head: true })
        .in("quiz_id", quizIds),
      client
        .from("quiz_sessions")
        .select("id", { count: "exact", head: true })
        .in("quiz_id", quizIds),
    ]);
    if (attemptResult.error) fail(attemptResult.error.message);
    if (sessionResult.error) fail(sessionResult.error.message);
    attempts = attemptResult.count ?? 0;
    sessions = sessionResult.count ?? 0;
  }
  const grants = await client
    .from("lesson_grants")
    .select("lesson_id", { count: "exact", head: true })
    .in("lesson_id", lessonIds);
  if (grants.error) fail(grants.error.message);
  if (
    (progress.count ?? 0) +
      (codes.count ?? 0) +
      attempts +
      sessions +
      (grants.count ?? 0) >
    0
  ) {
    throw new ApiError(
      "الدرس/الوحدة فيها تقدّم أو محاولات أو أكواد طلاب. أخفي الدرس أو احذف بياناته أولًا.",
    );
  }
}

function codeTargetLabel(input: {
  scope: CodeScope;
  courseTitle: string;
  lessonTitle: string | null;
  gradeLevel: number | null;
  term: number | null;
}): string {
  const gradeName =
    input.gradeLevel === 1
      ? "أولى ثانوي"
      : input.gradeLevel === 2
        ? "تانية ثانوي"
        : input.gradeLevel === 3
          ? "تالتة ثانوي"
          : "—";
  if (input.scope === "lesson") return `حصة: ${input.lessonTitle ?? "—"}`;
  if (input.scope === "term")
    return `${gradeName} • الترم ${input.term === 2 ? "الثاني" : "الأول"}`;
  if (input.scope === "grade") return `${gradeName} • كل الترمين`;
  return input.courseTitle;
}

export { uid };
