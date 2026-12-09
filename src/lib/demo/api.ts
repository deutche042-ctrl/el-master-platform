import type { PlatformApi } from "@/types/api";
import type {
  AnalyticsSummary,
  ClientErrorInput,
  AnalyticsEventInput,
  AdminOverview,
  AdminContentGaps,
  AdminQuiz,
  AdminStudentDetail,
  AdminStudentPatch,
  AuthUser,
  CourseAudienceRow,
  Course,
  CourseDetail,
  Enrollment,
  EnrollmentCode,
  EnrollmentWithCourse,
  Lesson,
  LessonBundle,
  LessonProgress,
  LeaderboardEntry,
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
import {
  clearStoredSession,
  mutateDb,
  profileById,
  readDb,
  readSession,
  subscribeDb,
  writeSession,
  writeDb,
  type DemoDatabase,
} from "@/lib/demo/store";
import { secureActivationCode, uid } from "@/lib/utils";
import { paginateRows } from "@/lib/adminPagination";
import type {
  AdminCodeQuery,
  AdminCodeSummary,
  GenerateCodesInput,
  ProgressInput,
} from "@/types/api";
import { DEMO_ACCOUNT_EMAILS } from "@/lib/demo/seed";

const now = () => new Date().toISOString();

function unauthorized(message = "سجّل الدخول الأول عشان تكمل."): never {
  throw new Error(message);
}

function currentDbUser(db: DemoDatabase): AuthUser {
  const session = readSession();
  if (!session) unauthorized();
  const profile = profileById(db, session.profileId);
  if (!profile) unauthorized();
  if (profile.status !== "active") {
    unauthorized("تم إيقاف حسابك. تواصل مع الدعم لإعادة تفعيله.");
  }
  return { ...profile, email: session.email };
}

function requireAdmin(db: DemoDatabase): AuthUser {
  const user = currentDbUser(db);
  if (user.role !== "admin") throw new Error("غير مصرح لك بهذا الإجراء.");
  return user;
}

function quizContext(db: DemoDatabase, quizId: string) {
  const quiz = db.quizzes.find((item) => item.id === quizId);
  if (!quiz) throw new Error("الكويز غير موجود.");
  const lesson = db.lessons.find((item) => item.id === quiz.lesson_id);
  if (!lesson) throw new Error("درس الكويز غير موجود.");
  const module = db.modules.find((item) => item.id === lesson.module_id);
  if (!module) throw new Error("وحدة الكويز غير موجودة.");
  const course = db.courses.find((item) => item.id === module.course_id);
  if (!course) throw new Error("كورس الكويز غير موجود.");
  return { quiz, lesson, module, course };
}

function quizSessionView(
  db: DemoDatabase,
  session: QuizSession,
): QuizSession {
  const used = attemptsUsedForQuiz(db, session.user_id, session.quiz_id);
  return {
    ...session,
    server_now: now(),
    attempts_used: used + 1,
    attempts_left: Math.max(0, 3 - used - 1),
  };
}

function isActiveEnrollment(enrollment: Enrollment): boolean {
  if (enrollment.status !== "active") return false;
  if (enrollment.expires_at && new Date(enrollment.expires_at) < new Date()) return false;
  return true;
}

function hasAccess(db: DemoDatabase, course: Course, user: Profile | null): boolean {
  if (user?.role === "admin") return true;
  if (!user) return course.is_free;
  if (user.status !== "active") return false;
  if (course.is_free) return true;
  const enrolled = db.enrollments.some(
    (enrollment) =>
      enrollment.user_id === user.id &&
      enrollment.course_id === course.id &&
      isActiveEnrollment(enrollment),
  );
  if (enrolled) return true;
  return db.gradeGrants.some(
    (grant) =>
      grant.user_id === user.id &&
      grant.grade_level === course.grade_level &&
      (grant.term === 0 || grant.term === course.term),
  );
}

function lessonsOfCourse(db: DemoDatabase, courseId: string): Lesson[] {
  const moduleIds = new Set(
    db.modules.filter((module) => module.course_id === courseId).map((module) => module.id),
  );
  return db.lessons.filter((lesson) => moduleIds.has(lesson.module_id));
}

function deleteLessonsCascade(db: DemoDatabase, lessonIds: Set<string>) {
  const quizIds = new Set(
    db.quizzes.filter((quiz) => lessonIds.has(quiz.lesson_id)).map((quiz) => quiz.id),
  );
  db.quizzes = db.quizzes.filter((quiz) => !quizIds.has(quiz.id));
  db.questions = db.questions.filter((question) => !quizIds.has(question.quiz_id));
  db.attempts = db.attempts.filter((attempt) => !quizIds.has(attempt.quiz_id));
  db.quizSessions = db.quizSessions.filter((session) => !quizIds.has(session.quiz_id));
  db.lessons = db.lessons.filter((lesson) => !lessonIds.has(lesson.id));
  db.progress = db.progress.filter((row) => !lessonIds.has(row.lesson_id));
}

function quizIdsForLessons(db: DemoDatabase, lessonIds: Set<string>) {
  return new Set(
    db.quizzes
      .filter((quiz) => lessonIds.has(quiz.lesson_id))
      .map((quiz) => quiz.id),
  );
}

function hasLessonStudentData(db: DemoDatabase, lessonIds: Set<string>) {
  const quizIds = quizIdsForLessons(db, lessonIds);
  return (
    db.progress.some((row) => lessonIds.has(row.lesson_id)) ||
    db.lessonGrants.some((row) => lessonIds.has(row.lesson_id)) ||
    db.codes.some((row) => Boolean(row.lesson_id && lessonIds.has(row.lesson_id))) ||
    db.attempts.some((row) => quizIds.has(row.quiz_id)) ||
    db.quizSessions.some((row) => quizIds.has(row.quiz_id))
  );
}

function assertLessonDeletionSafe(db: DemoDatabase, lessonIds: Set<string>) {
  if (hasLessonStudentData(db, lessonIds)) {
    throw new Error(
      "الدرس أو الوحدة فيها تقدم أو محاولات أو أكواد طلاب. أخفيها بدل حذفها أو احذف بياناتها أولًا.",
    );
  }
}

function attemptsUsedForQuiz(db: DemoDatabase, userId: string, quizId: string) {
  const completedSessions = db.quizSessions.filter(
    (row) =>
      row.user_id === userId &&
      row.quiz_id === quizId &&
      row.status !== "active",
  ).length;
  const legacyAttempts = db.attempts.filter(
    (row) => row.user_id === userId && row.quiz_id === quizId && !row.session_id,
  ).length;
  return completedSessions + legacyAttempts;
}

function expireQuizSessions(db: DemoDatabase, userId: string, quizId: string) {
  db.quizSessions.forEach((row) => {
    if (
      row.user_id === userId &&
      row.quiz_id === quizId &&
      row.status === "active" &&
      new Date(row.expires_at).getTime() <= Date.now()
    ) {
      row.status = "expired";
    }
  });
}

function mapEnrollments(db: DemoDatabase, userId: string): EnrollmentWithCourse[] {
  return db.enrollments
    .filter((enrollment) => enrollment.user_id === userId && isActiveEnrollment(enrollment))
    .map((enrollment) => {
      const course = db.courses.find((item) => item.id === enrollment.course_id);
      return course ? { ...enrollment, course } : null;
    })
    .filter((row): row is EnrollmentWithCourse => row !== null);
}

function mapLapsedEnrollments(db: DemoDatabase, userId: string): EnrollmentWithCourse[] {
  return db.enrollments
    .filter((enrollment) => enrollment.user_id === userId && !isActiveEnrollment(enrollment))
    .map((enrollment) => {
      const course = db.courses.find((item) => item.id === enrollment.course_id);
      return course ? { ...enrollment, course } : null;
    })
    .filter((row): row is EnrollmentWithCourse => row !== null);
}

function publicQuestions(db: DemoDatabase, quizId: string): PublicQuestion[] {
  return db.questions
    .filter((question) => question.quiz_id === quizId)
    .sort((a, b) => a.sort_order - b.sort_order)
    .map(({ correct_index: _correct, explanation: _explanation, ...rest }) => rest);
}

function leaderboardFor(db: DemoDatabase, grade?: number): LeaderboardEntry[] {
  const rows = new Map<string, { points: number; count: number; totalPct: number }>();
  for (const attempt of db.attempts) {
    const profile = profileById(db, attempt.user_id);
    if (!profile || profile.role !== "student" || profile.status !== "active") continue;
    if (grade && profile.grade_level !== grade) continue;
    const percent = attempt.total_questions
      ? (attempt.score / attempt.total_questions) * 100
      : 0;
    const current = rows.get(profile.id) ?? { points: 0, count: 0, totalPct: 0 };
    current.points += Math.round(percent);
    current.count += 1;
    current.totalPct += percent;
    rows.set(profile.id, current);
  }
  return [...rows.entries()]
    .map(([userId, row]) => {
      const profile = profileById(db, userId);
      return {
        user_id: userId,
        full_name: profile?.full_name ?? "طالب",
        grade_level: profile?.grade_level ?? 1,
        points: row.points,
        quizzes_taken: row.count,
        average_score: Math.round(row.totalPct / Math.max(1, row.count)),
      };
    })
    .sort((a, b) => b.points - a.points || b.average_score - a.average_score)
    .slice(0, 25);
}

export const demoApi: PlatformApi = {
  mode: "demo",

  async getCurrentUser() {
    const db = readDb();
    const session = readSession();
    if (!session) return null;
    const profile = profileById(db, session.profileId);
    if (!profile) return null;
    if (profile.status !== "active") {
      clearStoredSession();
      return null;
    }
    return { ...profile, email: session.email };
  },

  onAuthChange(callback) {
    const emit = async () => callback(await demoApi.getCurrentUser());
    const unsubscribe = subscribeDb(() => void emit());
    void emit();
    return unsubscribe;
  },

  async signIn(email, password) {
    const db = readDb();
    const normalized = email.trim().toLowerCase();
    const profileId = Object.entries(db.emails).find(
      ([, value]) => value.toLowerCase() === normalized,
    )?.[0];
    if (!profileId) throw new Error("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
    if (db.passwords[normalized] !== password)
      throw new Error("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
    const profile = profileById(db, profileId);
    if (!profile) throw new Error("البريد الإلكتروني أو كلمة المرور غير صحيحة.");
    if (profile.status === "suspended") {
      throw new Error("تم إيقاف حسابك. تواصل مع الدعم لإعادة تفعيله.");
    }
    if (profile.status === "pending") {
      throw new Error("حسابك في انتظار موافقة الإدارة. جرّب تاني بعد شوية.");
    }

    const sessionId = uid("sess");
    profile.active_session_id = sessionId;
    db.passwords[normalized] = password;
    writeDb(db);
    writeSession({ profileId, sessionId, email: normalized, createdAt: now() });
    return { ...profile, email: normalized };
  },

  async signUp(input: SignUpInput): Promise<SignUpResult> {
    const email = input.email.trim().toLowerCase();
    const phone = input.phone.trim();

    mutateDb((db) => {
      if (db.passwords[email] || Object.values(db.emails).includes(email)) {
        throw new Error("البريد الإلكتروني مستخدم بالفعل. جرّب تسجيل الدخول.");
      }
      if (db.profiles.some((profile) => profile.phone === phone)) {
        throw new Error("رقم الهاتف مسجل بالفعل. سجّل الدخول أو استخدم رقم آخر.");
      }
      const id = uid("u");
      const profile: Profile = {
        id,
        full_name: input.full_name.trim(),
        phone,
        grade_level: input.grade_level,
        role: "student",
        status: "pending",
        suspended_at: null,
        suspended_reason: null,
        active_session_id: null,
        created_at: now(),
      };
      db.profiles.push(profile);
      db.emails[id] = email;
      db.passwords[email] = input.password;
    });

    clearStoredSession();
    return { user: null, needsEmailConfirmation: false, needsApproval: true };
  },

  async signOut() {
    const session = readSession();
    if (session) {
      mutateDb((db) => {
        const profile = profileById(db, session.profileId);
        if (profile && profile.active_session_id === session.sessionId) {
          profile.active_session_id = null;
        }
      });
    }
    clearStoredSession();
  },

  async updatePassword(password): Promise<void> {
    const session = readSession();
    if (!session) unauthorized();
    if (password.length < 8) throw new Error("كلمة المرور لازم تكون 8 أحرف على الأقل.");
    mutateDb((db) => {
      const email = db.emails[session.profileId];
      if (email) db.passwords[email] = password;
    });
  },

  async updateProfile(patch) {
    const session = readSession();
    if (!session) unauthorized();
    let updated: AuthUser | null = null;
    mutateDb((db) => {
      const profile = profileById(db, session.profileId);
      if (!profile) throw new Error("الحساب غير موجود.");
      if (patch.phone) {
        const phone = patch.phone.trim();
        const taken = db.profiles.some(
          (item) => item.id !== profile.id && item.phone === phone,
        );
        if (taken) throw new Error("رقم الهاتف مسجل بالفعل.");
        profile.phone = phone;
      }
      if (patch.full_name) profile.full_name = patch.full_name.trim();
      if (patch.grade_level) profile.grade_level = patch.grade_level as 1 | 2 | 3;
      updated = { ...profile, email: session.email };
    });
    if (!updated) throw new Error("تعذّر تحديث البيانات.");
    return updated;
  },

  async setActiveSession(profileId, sessionId) {
    mutateDb((db) => {
      const profile = profileById(db, profileId);
      if (!profile) return;
      if (profile.status === "suspended") {
        throw new Error("تم إيقاف حسابك. تواصل مع الدعم لإعادة تفعيله.");
      }
      if (profile.status === "pending") {
        throw new Error("حسابك في انتظار موافقة الإدارة. جرّب تاني بعد شوية.");
      }
      profile.active_session_id = sessionId;
    });
  },

  subscribeSession(profileId, callback) {
    const check = () => {
      const db = readDb();
      const profile = profileById(db, profileId);
      if (!profile) {
        callback(null);
        return;
      }
      callback(
        profile.status === "active"
          ? profile.active_session_id
          : profile.status === "pending"
            ? "pending"
            : "suspended",
      );
    };
    const unsubscribe = subscribeDb(check);
    check();
    return unsubscribe;
  },

  async listCourses(filters) {
    const db = readDb();
    return db.courses
      .filter((course) => filters?.includeUnpublished || course.is_published)
      .filter((course) => !filters?.grade || course.grade_level === filters.grade)
      .filter((course) => !filters?.type || course.course_type === filters.type)
      .sort((a, b) => a.sort_order - b.sort_order);
  },

  async listCourseStats() {
    const db = readDb();
    return db.courses.map((course) => {
      const lessons = lessonsOfCourse(db, course.id);
      return {
        course_id: course.id,
        total_lessons: lessons.length,
        total_minutes: lessons.reduce((sum, lesson) => sum + lesson.duration_minutes, 0),
        total_quizzes: lessons.filter((lesson) => lesson.lesson_type === "quiz").length,
      };
    });
  },

  async getCourseDetail(courseId, userId): Promise<CourseDetail | null> {
    const db = readDb();
    const course = db.courses.find((item) => item.id === courseId);
    if (!course) return null;
    const user = (userId ? profileById(db, userId) : null) ?? null;
    if (!course.is_published && user?.role !== "admin") return null;

    const modules = db.modules
      .filter((module) => module.course_id === course.id)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((module) => ({
        id: module.id,
        title: module.title,
        sort_order: module.sort_order,
        lessons: db.lessons
          .filter((lesson) => lesson.module_id === module.id)
          .sort((a, b) => a.sort_order - b.sort_order)
          .map((lesson) => ({
            id: lesson.id,
            title: lesson.title,
            lesson_type: lesson.lesson_type,
            duration_minutes: lesson.duration_minutes,
            is_free_preview: lesson.is_free_preview,
            sort_order: lesson.sort_order,
            has_quiz: db.quizzes.some((quiz) => quiz.lesson_id === lesson.id),
            quiz_id:
              db.quizzes.find((quiz) => quiz.lesson_id === lesson.id)?.id ?? null,
            can_open:
              lesson.is_free_preview ||
              hasAccess(db, course, user) ||
              db.lessonGrants.some(
                (grant) => grant.user_id === userId && grant.lesson_id === lesson.id,
              ),
          })),
      }));

    const enrolled = Boolean(
      userId &&
        db.enrollments.some(
          (enrollment) =>
            enrollment.user_id === userId &&
            enrollment.course_id === course.id &&
            isActiveEnrollment(enrollment),
        ),
    );

    const lessons = lessonsOfCourse(db, course.id);
    return {
      ...course,
      modules,
      enrolled,
      has_access: Boolean(hasAccess(db, course, user)),
      is_admin: user?.role === "admin",
      stats: {
        total_lessons: lessons.length,
        total_minutes: lessons.reduce((sum, lesson) => sum + lesson.duration_minutes, 0),
      },
    };
  },

  async getMyEnrollments(userId) {
    return mapEnrollments(readDb(), userId);
  },

  async getMyLapsedEnrollments(userId) {
    return mapLapsedEnrollments(readDb(), userId);
  },

  async getEnrollment(userId, courseId) {
    const db = readDb();
    return (
      db.enrollments.find(
        (enrollment) =>
          enrollment.user_id === userId &&
          enrollment.course_id === courseId &&
          isActiveEnrollment(enrollment),
      ) ?? null
    );
  },

  async redeemCode(code): Promise<RedeemResult> {
    const session = readSession();
    if (!session) return { success: false, error: "unauthenticated" };
    if (profileById(readDb(), session.profileId)?.status !== "active") {
      return { success: false, error: "suspended" };
    }
    let result: RedeemResult = { success: false, error: "unknown" };
    mutateDb((db) => {
      const normalized = code.trim().toUpperCase();
      const codeRow = db.codes.find((item) => item.code === normalized);
      if (!codeRow) {
        result = { success: false, error: "not_found" };
        return;
      }
      if (codeRow.is_used) {
        result = { success: false, error: "used" };
        return;
      }
      if (!codeRow.is_active) {
        result = { success: false, error: "disabled" };
        return;
      }
      if (codeRow.expires_at && new Date(codeRow.expires_at) < new Date()) {
        result = { success: false, error: "expired" };
        return;
      }

      if (codeRow.scope === "lesson" && codeRow.lesson_id) {
        const existingGrant = db.lessonGrants.some(
          (grant) =>
            grant.user_id === session.profileId && grant.lesson_id === codeRow.lesson_id,
        );
        if (existingGrant) {
          result = { success: false, error: "already_enrolled", scope: "lesson" };
          return;
        }
        db.lessonGrants.push({
          user_id: session.profileId,
          lesson_id: codeRow.lesson_id,
        });
        const lesson = db.lessons.find((item) => item.id === codeRow.lesson_id);
        const module = lesson
          ? db.modules.find((item) => item.id === lesson.module_id)
          : undefined;
        codeRow.is_used = true;
        codeRow.used_by = session.profileId;
        codeRow.used_at = now();
        result = {
          success: true,
          scope: "lesson",
          lesson_id: codeRow.lesson_id,
          course_id: module?.course_id,
        };
        return;
      }

      if (codeRow.scope === "grade" || codeRow.scope === "term") {
        const term = codeRow.scope === "term" ? (codeRow.term ?? 1) : 0;
        const grade = codeRow.grade_level ?? 1;
        const existingGrant = db.gradeGrants.some(
          (grant) =>
            grant.user_id === session.profileId &&
            grant.grade_level === grade &&
            grant.term === term,
        );
        if (existingGrant) {
          result = { success: false, error: "already_enrolled", scope: codeRow.scope };
          return;
        }
        db.gradeGrants.push({ user_id: session.profileId, grade_level: grade, term });
        db.courses
          .filter(
            (course) =>
              course.grade_level === grade &&
              (codeRow.scope === "grade" || course.term === codeRow.term),
          )
          .forEach((course) => {
            const row = db.enrollments.find(
              (enrollment) =>
                enrollment.user_id === session.profileId &&
                enrollment.course_id === course.id,
            );
            if (row) {
              row.status = "active";
              row.source = "code";
              row.enrolled_at = now();
              row.expires_at = null;
            } else {
              db.enrollments.push({
                id: uid("e"),
                user_id: session.profileId,
                course_id: course.id,
                source: "code",
                status: "active",
                enrolled_at: now(),
                expires_at: null,
              });
            }
          });
        codeRow.is_used = true;
        codeRow.used_by = session.profileId;
        codeRow.used_at = now();
        result = {
          success: true,
          scope: codeRow.scope,
          grade_level: grade as 1 | 2 | 3,
          term: codeRow.term,
        };
        return;
      }

      const courseId = codeRow.course_id;
      if (!courseId) {
        result = { success: false, error: "not_found" };
        return;
      }
      const existing = db.enrollments.find(
        (enrollment) =>
          enrollment.user_id === session.profileId &&
          enrollment.course_id === courseId &&
          isActiveEnrollment(enrollment),
      );
      if (existing) {
        result = { success: false, error: "already_enrolled", scope: "course" };
        return;
      }
      const revoked = db.enrollments.find(
        (enrollment) =>
          enrollment.user_id === session.profileId &&
          enrollment.course_id === courseId,
      );
      if (revoked) {
        revoked.status = "active";
        revoked.source = "code";
        revoked.enrolled_at = now();
      } else {
        db.enrollments.push({
          id: uid("e"),
          user_id: session.profileId,
          course_id: courseId,
          source: "code",
          status: "active",
          enrolled_at: now(),
          expires_at: null,
        });
      }
      codeRow.is_used = true;
      codeRow.used_by = session.profileId;
      codeRow.used_at = now();
      result = { success: true, scope: "course", course_id: courseId };
    });
    return result;
  },

  async getLessonBundle(lessonId): Promise<LessonBundle | null> {
    const db = readDb();
    const lesson = db.lessons.find((item) => item.id === lessonId);
    if (!lesson) return null;
    const module = db.modules.find((item) => item.id === lesson.module_id);
    if (!module) return null;
    const course = db.courses.find((item) => item.id === module.course_id);
    if (!course) return null;
    if (!course.is_published) return null;

    const user = readSession() ? currentDbUser(db) : null;
    const lessonGranted = db.lessonGrants.some(
      (grant) => grant.user_id === user?.id && grant.lesson_id === lesson.id,
    );
    if (!hasAccess(db, course, user) && !lesson.is_free_preview && !lessonGranted) {
      return null;
    }

    const quizRow = db.quizzes.find((quiz) => quiz.lesson_id === lesson.id);
    const quiz: Quiz & { questions: PublicQuestion[] } | null = quizRow
      ? { ...quizRow, questions: publicQuestions(db, quizRow.id) }
      : null;
    const progress =
      db.progress.find(
        (row) => row.user_id === user?.id && row.lesson_id === lesson.id,
      ) ?? null;

    return { lesson, course, module_title: module.title, quiz, progress };
  },

  async getMyProgress(userId) {
    return readDb().progress.filter((row) => row.user_id === userId);
  },

  async saveProgress(input: ProgressInput) {
    const user = currentDbUser(readDb());
    let saved: LessonProgress | null = null;
    mutateDb((db) => {
      const existing = db.progress.find(
        (row) => row.user_id === user.id && row.lesson_id === input.lesson_id,
      );
      if (existing) {
        existing.completed = existing.completed || input.completed;
        existing.last_position_seconds = Math.max(
          existing.last_position_seconds,
          input.last_position_seconds,
        );
        existing.updated_at = now();
        saved = existing;
      } else {
        const row: LessonProgress = {
          user_id: user.id,
          lesson_id: input.lesson_id,
          completed: input.completed,
          last_position_seconds: input.last_position_seconds,
          updated_at: now(),
        };
        db.progress.push(row);
        saved = row;
      }
    });
    if (!saved) throw new Error("تعذّر حفظ التقدم.");
    return saved;
  },

  async getMyAttempts(userId) {
    return readDb()
      .attempts.filter((attempt) => attempt.user_id === userId)
      .sort((a, b) => +new Date(b.completed_at) - +new Date(a.completed_at));
  },

  async startQuizSession(quizId) {
    let db = readDb();
    const user = currentDbUser(db);
    const { course } = quizContext(db, quizId);
    if (!hasAccess(db, course, user) && user.role !== "admin") {
      throw new Error("مفيش وصول لده الكويز.");
    }
    mutateDb((inner) => expireQuizSessions(inner, user.id, quizId));
    db = readDb();

    const questions = db.questions.filter((question) => question.quiz_id === quizId);
    if (!questions.length) {
      throw new Error("الكويز لسه بيتجهز. جرّب تاني بعد ما الأسئلة تتضاف.");
    }

    const current = db.quizSessions.find(
      (row) =>
        row.user_id === user.id &&
        row.quiz_id === quizId &&
        row.status === "active" &&
        new Date(row.expires_at).getTime() > Date.now(),
    );
    if (current) return quizSessionView(db, current);

    const used = attemptsUsedForQuiz(db, user.id, quizId);
    if (used >= 3) {
      throw new Error("استهلكت الحد الأقصى 3 محاولات لهذا الكويز.");
    }

    const quiz = db.quizzes.find((item) => item.id === quizId);
    if (!quiz) throw new Error("الكويز غير موجود.");
    const session: QuizSession = {
      id: uid("qs"),
      user_id: user.id,
      quiz_id: quizId,
      attempt_no: used + 1,
      started_at: now(),
      expires_at: new Date(
        Date.now() + quiz.time_limit_minutes * 60_000,
      ).toISOString(),
      server_now: now(),
      status: "active",
      attempts_used: used,
      attempts_left: Math.max(0, 3 - used),
    };
    mutateDb((inner) => {
      inner.quizSessions.push(session);
    });
    return quizSessionView(db, session);
  },

  async submitQuizAttempt(input) {
    const user = currentDbUser(readDb());
    let output: { attempt: QuizAttempt; review: ReturnType<typeof buildReview> } | null = null;
    mutateDb((db) => {
      const session = db.quizSessions.find(
        (row) => row.id === input.sessionId && row.user_id === user.id,
      );
      if (!session) throw new Error("جلسة الكويز غير موجودة.");
      if (session.status !== "active") throw new Error("تم تسليم المحاولة بالفعل.");
      if (Date.now() > new Date(session.expires_at).getTime() + 15_000) {
        session.status = "expired";
        throw new Error("انتهى وقت الكويز.");
      }

      const questions = db.questions
        .filter((question) => question.quiz_id === session.quiz_id)
        .sort((a, b) => a.sort_order - b.sort_order);
      if (!questions.length) {
        throw new Error("الكويز لسه بيتجهز. جرّب تاني بعد ما الأسئلة تتضاف.");
      }
      const review = buildReview(questions, input.answers);
      const attempt: QuizAttempt = {
        id: uid("a"),
        user_id: user.id,
        quiz_id: session.quiz_id,
        session_id: session.id,
        attempt_no: session.attempt_no,
        score: review.filter((row) => row.is_correct).length,
        total_questions: questions.length,
        answers: input.answers,
        review_snapshot: review,
        completed_at: now(),
      };
      db.attempts.push(attempt);
      session.status = "submitted";
      output = { attempt, review };
    });
    if (!output) throw new Error("تعذّر تسجيل المحاولة.");
    const written = output as { attempt: QuizAttempt; review: ReturnType<typeof buildReview> };
    return written;
  },

  async recordAnalyticsEvent(input: AnalyticsEventInput) {
    mutateDb((db) => {
      db.analyticsEvents.push({
        ...input,
        id: uid("evt"),
        created_at: now(),
      });
      if (db.analyticsEvents.length > 2000) {
        db.analyticsEvents.splice(0, db.analyticsEvents.length - 2000);
      }
    });
  },

  async getMyNotifications(userId: string): Promise<UserNotification[]> {
    const db = readDb();
    const user = currentDbUser(db);
    if (user.id !== userId) throw new Error("غير مصرح لك بهذا الإجراء.");
    return db.notifications
      .filter((row) => row.user_id === userId)
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .slice(0, 20);
  },

  async markNotificationRead(notificationId: string) {
    const db = readDb();
    const user = currentDbUser(db);
    mutateDb((inner) => {
      const notification = inner.notifications.find(
        (row) => row.id === notificationId && row.user_id === user.id,
      );
      if (notification) notification.read_at = now();
    });
  },

  async recordClientError(input: ClientErrorInput) {
    mutateDb((db) => {
      db.errorEvents.push({
        ...input,
        id: uid("err"),
        created_at: now(),
      });
      if (db.errorEvents.length > 250) {
        db.errorEvents.splice(0, db.errorEvents.length - 250);
      }
    });
  },

  async getLeaderboard(grade) {
    return leaderboardFor(readDb(), grade);
  },

  async adminListCourses() {
    const db = readDb();
    requireAdmin(db);
    return [...db.courses].sort(
      (a, b) => a.grade_level - b.grade_level || a.sort_order - b.sort_order,
    );
  },

  async adminSaveCourse(input) {
    const db = readDb();
    requireAdmin(db);
    let saved: Course | null = null;
    mutateDb((inner) => {
      if (input.id) {
        const existing = inner.courses.find((course) => course.id === input.id);
        if (!existing) throw new Error("الكورس غير موجود.");
        Object.assign(existing, {
          title: input.title ?? existing.title,
          description: input.description ?? existing.description,
          grade_level: input.grade_level ?? existing.grade_level,
          course_type: input.course_type ?? existing.course_type,
          thumbnail_url: input.thumbnail_url ?? existing.thumbnail_url,
          is_free: input.is_free ?? existing.is_free,
          is_published: input.is_published ?? existing.is_published,
          term: input.term === undefined ? existing.term : input.term,
          sort_order: input.sort_order ?? existing.sort_order,
        });
        saved = existing;
      } else {
        const course: Course = {
          id: uid("c"),
          title: input.title?.trim() || "كورس جديد",
          description: input.description ?? "",
          grade_level: (input.grade_level ?? 1) as 1 | 2 | 3,
          course_type: input.course_type ?? "unit",
          thumbnail_url: input.thumbnail_url ?? null,
          is_free: input.is_free ?? false,
          is_published: input.is_published ?? true,
          term: input.term ?? null,
          sort_order:
            input.sort_order ??
            Math.max(0, ...inner.courses.map((course) => course.sort_order)) + 1,
          created_at: now(),
        };
        inner.courses.push(course);
        saved = course;
      }
    });
    if (!saved) throw new Error("تعذّر حفظ الكورس.");
    return saved;
  },

  async adminDeleteCourse(courseId) {
    const db = readDb();
    requireAdmin(db);
    mutateDb((inner) => {
      const moduleIds = new Set(
        inner.modules.filter((module) => module.course_id === courseId).map((m) => m.id),
      );
      const lessonIds = new Set(
        inner.lessons.filter((lesson) => moduleIds.has(lesson.module_id)).map((l) => l.id),
      );
      assertLessonDeletionSafe(inner, lessonIds);
      if (
        inner.enrollments.some((row) => row.course_id === courseId) ||
        inner.codes.some(
          (row) =>
            row.course_id === courseId ||
            Boolean(row.lesson_id && lessonIds.has(row.lesson_id)),
        )
      ) {
        throw new Error(
          "الكورس فيه اشتراكات أو أكواد طلاب. أخفيه بدل حذفه أو احذف بياناته أولًا.",
        );
      }
      deleteLessonsCascade(inner, lessonIds);
      inner.modules = inner.modules.filter((module) => module.course_id !== courseId);
      inner.courses = inner.courses.filter((course) => course.id !== courseId);
      inner.enrollments = inner.enrollments.filter((row) => row.course_id !== courseId);
      inner.codes = inner.codes.filter((row) => row.course_id !== courseId);
    });
  },

  async adminGetCourseContent(courseId) {
    const db = readDb();
    requireAdmin(db);
    return db.modules
      .filter((module) => module.course_id === courseId)
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((module) => ({
        ...module,
        lessons: db.lessons
          .filter((lesson) => lesson.module_id === module.id)
          .sort((a, b) => a.sort_order - b.sort_order),
      }));
  },

  async adminSaveModule(input) {
    const db = readDb();
    requireAdmin(db);
    let saved: Module | null = null;
    mutateDb((inner) => {
      if (input.id) {
        const existing = inner.modules.find((module) => module.id === input.id);
        if (!existing) throw new Error("الوحدة غير موجودة.");
        existing.title = input.title ?? existing.title;
        existing.sort_order = input.sort_order ?? existing.sort_order;
        saved = existing;
      } else {
        if (!input.course_id) throw new Error("اختر الكورس أولًا.");
        const module: Module = {
          id: uid("m"),
          course_id: input.course_id,
          title: input.title?.trim() || "وحدة جديدة",
          sort_order:
            input.sort_order ??
            Math.max(
              0,
              ...inner.modules
                .filter((item) => item.course_id === input.course_id)
                .map((item) => item.sort_order),
            ) + 1,
        };
        inner.modules.push(module);
        saved = module;
      }
    });
    if (!saved) throw new Error("تعذّر حفظ الوحدة.");
    return saved;
  },

  async adminDeleteModule(moduleId) {
    const db = readDb();
    requireAdmin(db);
    mutateDb((inner) => {
      const lessonIds = new Set(
        inner.lessons
          .filter((lesson) => lesson.module_id === moduleId)
          .map((lesson) => lesson.id),
      );
      assertLessonDeletionSafe(inner, lessonIds);
      deleteLessonsCascade(inner, lessonIds);
      inner.modules = inner.modules.filter((module) => module.id !== moduleId);
    });
  },

  async adminSaveLesson(input) {
    const db = readDb();
    requireAdmin(db);
    let saved: Lesson | null = null;
    mutateDb((inner) => {
      if (input.id) {
        const existing = inner.lessons.find((lesson) => lesson.id === input.id);
        if (!existing) throw new Error("الدرس غير موجود.");
        const beforeType = existing.lesson_type;
        Object.assign(existing, {
          title: input.title ?? existing.title,
          lesson_type: input.lesson_type ?? existing.lesson_type,
          video_provider: input.video_provider ?? existing.video_provider,
          video_ref: input.video_ref !== undefined ? input.video_ref : existing.video_ref,
          pdf_url: input.pdf_url !== undefined ? input.pdf_url : existing.pdf_url,
          duration_minutes: input.duration_minutes ?? existing.duration_minutes,
          is_free_preview: input.is_free_preview ?? existing.is_free_preview,
          sort_order: input.sort_order ?? existing.sort_order,
        });
        if (beforeType === "quiz" && existing.lesson_type !== "quiz") {
          const quiz = inner.quizzes.find((item) => item.lesson_id === existing.id);
          if (quiz) {
            inner.questions = inner.questions.filter((q) => q.quiz_id !== quiz.id);
            inner.attempts = inner.attempts.filter((a) => a.quiz_id !== quiz.id);
            inner.quizzes = inner.quizzes.filter((q) => q.id !== quiz.id);
          }
        }
        saved = existing;
      } else {
        if (!input.module_id) throw new Error("اختر الوحدة أولًا.");
        const lesson: Lesson = {
          id: uid("l"),
          module_id: input.module_id,
          title: input.title?.trim() || "درس جديد",
          lesson_type: input.lesson_type ?? "explanation",
          video_provider: input.video_provider ?? "r2",
          video_ref: input.video_ref ?? null,
          pdf_url: input.pdf_url ?? null,
          duration_minutes: input.duration_minutes ?? 20,
          is_free_preview: input.is_free_preview ?? false,
          sort_order:
            input.sort_order ??
            Math.max(
              0,
              ...inner.lessons
                .filter((item) => item.module_id === input.module_id)
                .map((item) => item.sort_order),
            ) + 1,
        };
        inner.lessons.push(lesson);
        if (lesson.lesson_type === "quiz") {
          inner.quizzes.push({
            id: uid("q"),
            lesson_id: lesson.id,
            title: lesson.title,
            time_limit_minutes: 10,
            passing_score: 60,
          });
        }
        saved = lesson;
      }
    });
    if (!saved) throw new Error("تعذّر حفظ الدرس.");
    return saved;
  },

  async adminDeleteLesson(lessonId) {
    const db = readDb();
    requireAdmin(db);
    mutateDb((inner) => {
      assertLessonDeletionSafe(inner, new Set([lessonId]));
      deleteLessonsCascade(inner, new Set([lessonId]));
    });
  },

  async adminListCodes(query: AdminCodeQuery = {}) {
    const db = readDb();
    requireAdmin(db);
    const mapped = [...db.codes]
      .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at))
      .map((code) => {
        const lesson = db.lessons.find((item) => item.id === code.lesson_id);
        const gradeName =
          code.grade_level === 1
            ? "أولى ثانوي"
            : code.grade_level === 2
              ? "تانية ثانوي"
              : code.grade_level === 3
                ? "تالتة ثانوي"
                : "—";
        return {
          ...code,
          course_title:
            db.courses.find((course) => course.id === code.course_id)?.title ?? "—",
          lesson_title: lesson?.title ?? null,
          target_label:
            code.scope === "lesson"
              ? `حصة: ${lesson?.title ?? "—"}`
              : code.scope === "term"
                ? `${gradeName} • الترم ${code.term === 2 ? "الثاني" : "الأول"}`
                : code.scope === "grade"
                  ? `${gradeName} • كل الترمين`
                  : (db.courses.find((course) => course.id === code.course_id)?.title ??
                    "—"),
          used_by_name: code.used_by
            ? (profileById(db, code.used_by)?.full_name ?? "—")
            : null,
        };
      });
    const now = Date.now();
    const term = query.search?.trim().toLowerCase();
    const filtered = mapped.filter((code) => {
      if (query.scope && query.scope !== "all" && code.scope !== query.scope) {
        return false;
      }
      if (query.status === "used" && !code.is_used) return false;
      if (query.status === "disabled" && (code.is_used || code.is_active)) {
        return false;
      }
      if (
        query.status === "available" &&
        (code.is_used ||
          !code.is_active ||
          (code.expires_at && new Date(code.expires_at).getTime() <= now))
      ) {
        return false;
      }
      if (
        query.status === "expired" &&
        (code.is_used ||
          !code.is_active ||
          !code.expires_at ||
          new Date(code.expires_at).getTime() > now)
      ) {
        return false;
      }
      return (
        !term ||
        `${code.code} ${code.batch_name ?? ""} ${code.target_label} ${code.used_by_name ?? ""}`
          .toLowerCase()
          .includes(term)
      );
    });
    return paginateRows(filtered, query.page ?? 1, query.pageSize ?? 50);
  },

  async adminCodesSummary(): Promise<AdminCodeSummary> {
    const db = readDb();
    requireAdmin(db);
    const now = Date.now();
    const total = db.codes.length;
    const used = db.codes.filter((code) => code.is_used).length;
    const disabled = db.codes.filter(
      (code) => !code.is_used && !code.is_active,
    ).length;
    const expired = db.codes.filter(
      (code) =>
        !code.is_used &&
        code.is_active &&
        code.expires_at &&
        new Date(code.expires_at).getTime() <= now,
    ).length;
    const available = db.codes.filter(
      (code) =>
        !code.is_used &&
        code.is_active &&
        (!code.expires_at || new Date(code.expires_at).getTime() > now),
    ).length;
    return { total, available, used, disabled, expired };
  },

  async adminGenerateCodes(input: GenerateCodesInput) {
    const db = readDb();
    requireAdmin(db);
    const quantity = Math.min(500, Math.max(1, Math.floor(input.quantity)));
    let generated: EnrollmentCode[] = [];
    mutateDb((inner) => {
      if (input.scope === "course" && !inner.courses.some((c) => c.id === input.course_id)) {
        throw new Error("الكورس غير موجود.");
      }
      if (input.scope === "lesson" && !inner.lessons.some((l) => l.id === input.lesson_id)) {
        throw new Error("الدرس غير موجود.");
      }
      const existing = new Set(inner.codes.map((row) => row.code));
      const rows: EnrollmentCode[] = [];
      let guard = 0;
      while (rows.length < quantity && guard < quantity * 40) {
        guard += 1;
        const code = secureActivationCode();
        if (existing.has(code)) continue;
        existing.add(code);
        rows.push({
          id: uid("code"),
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
          created_at: now(),
        });
      }
      inner.codes.push(...rows);
      generated = rows;
    });
    return generated;
  },

  async adminDeleteCode(codeId) {
    const db = readDb();
    requireAdmin(db);
    mutateDb((inner) => {
      inner.codes = inner.codes.filter((code) => code.id !== codeId);
    });
  },

  async adminCourseAudience(courseId): Promise<CourseAudienceRow[]> {
    const db = readDb();
    requireAdmin(db);
    return db.profiles
      .filter((profile) => profile.role === "student")
      .map((profile) => {
        const progressRows = db.progress.filter((row) => row.user_id === profile.id);
        return {
          user_id: profile.id,
          full_name: profile.full_name,
          phone: profile.phone,
          grade_level: profile.grade_level,
          status: profile.status,
          enrolled: db.enrollments.some(
            (row) =>
              row.user_id === profile.id &&
              row.course_id === courseId &&
              row.status === "active",
          ),
          blocked: db.courseBlocks.some(
            (row) => row.user_id === profile.id && row.course_id === courseId,
          ),
          blocked_reason:
            db.courseBlocks.find(
              (row) => row.user_id === profile.id && row.course_id === courseId,
            )?.reason ?? null,
          completed_lessons: progressRows.filter((row) => row.completed).length,
          tracked_lessons: progressRows.length,
          last_activity:
            progressRows.map((row) => row.updated_at).sort().at(-1) ?? null,
        };
      })
      .filter((row) => row.enrolled || row.blocked || row.tracked_lessons > 0);
  },

  async adminSetCourseBlock(userId, courseId, blocked, reason): Promise<void> {
    const db = readDb();
    requireAdmin(db);
    mutateDb((inner) => {
      inner.courseBlocks = inner.courseBlocks.filter(
        (row) => !(row.user_id === userId && row.course_id === courseId),
      );
      if (blocked) {
        inner.courseBlocks.push({
          user_id: userId,
          course_id: courseId,
          reason: reason?.trim() || null,
        });
      }
    });
  },

  async uploadCourseMedia(): Promise<string> {
    throw new Error("رفع الملفات متاح على المنصة الحقيقية فقط.");
  },

  async getMediaUrl(ref): Promise<string> {
    return ref;
  },

  async adminSetCodeActive(codeId, active): Promise<void> {
    const db = readDb();
    requireAdmin(db);
    mutateDb((inner) => {
      const row = inner.codes.find((code) => code.id === codeId);
      if (row) row.is_active = active;
    });
  },

  async adminSetStudentPassword(userId, password): Promise<void> {
    const db = readDb();
    requireAdmin(db);
    if (password.length < 6) throw new Error("كلمة المرور لازم تكون 6 أحرف على الأقل.");
    const email = db.emails[userId];
    if (!email) throw new Error("الطالب غير موجود.");
    mutateDb((inner) => {
      inner.passwords[email] = password;
      const profile = profileById(inner, userId);
      if (profile) profile.active_session_id = "revoked";
    });
  },

  async adminListStudents(): Promise<StudentSummary[]> {
    const db = readDb();
    requireAdmin(db);
    return db.profiles
      .filter((profile) => profile.role === "student")
      .map((profile) => {
        const enrollments = mapEnrollments(db, profile.id);
        const attempts = db.attempts.filter((attempt) => attempt.user_id === profile.id);
        const totalPct = attempts.reduce(
          (sum, attempt) =>
            sum + (attempt.total_questions ? (attempt.score / attempt.total_questions) * 100 : 0),
          0,
        );
        const completedLessons = db.progress.filter(
          (row) => row.user_id === profile.id && row.completed,
        ).length;
        return {
          ...profile,
          enrollments,
          attempts_count: attempts.length,
          average_score: Math.round(totalPct / Math.max(1, attempts.length)),
          completed_lessons: completedLessons,
        };
      })
      .sort((a, b) => b.attempts_count - a.attempts_count);
  },

  async adminSearchStudents(query) {
    const rows = await demoApi.adminListStudents();
    const search = query.search?.trim().toLowerCase() ?? "";
    const filtered = rows.filter((student) => {
      if (query.grade && student.grade_level !== query.grade) return false;
      if (query.status && student.status !== query.status) return false;
      if (
        search &&
        !`${student.full_name} ${student.phone}`.toLowerCase().includes(search)
      ) {
        return false;
      }
      return true;
    });
    const page = Math.max(1, query.page ?? 1);
    const pageSize = Math.max(1, Math.min(100, query.pageSize ?? 12));
    return {
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      total: filtered.length,
      page,
      pageSize,
    };
  },

  async adminSetEnrollment(userId, courseId, active) {
    const db = readDb();
    requireAdmin(db);
    mutateDb((inner) => {
      const existing = inner.enrollments.find(
        (row) => row.user_id === userId && row.course_id === courseId,
      );
      if (existing) {
        existing.status = active ? "active" : "revoked";
        if (active) {
          existing.source = "manual_admin";
          existing.enrolled_at = now();
          existing.expires_at = null;
        }
      } else if (active) {
        inner.enrollments.push({
          id: uid("e"),
          user_id: userId,
          course_id: courseId,
          source: "manual_admin",
          status: "active",
          enrolled_at: now(),
          expires_at: null,
        });
      }
    });
  },

  async adminStudentDetail(userId): Promise<AdminStudentDetail> {
    const db = readDb();
    requireAdmin(db);
    const profile = profileById(db, userId);
    if (!profile) throw new Error("الطالب غير موجود.");
    const enrollments = db.enrollments
      .filter((row) => row.user_id === userId)
      .map((row) => {
        const course = db.courses.find((item) => item.id === row.course_id);
        return {
          id: row.id,
          course_id: row.course_id,
          course_title: course?.title ?? "—",
          grade_level: course?.grade_level ?? profile.grade_level,
          source: row.source,
          status: row.status,
          enrolled_at: row.enrolled_at,
          expires_at: row.expires_at,
        };
      })
      .sort((a, b) => b.enrolled_at.localeCompare(a.enrolled_at));
    const attempts = db.attempts
      .filter((row) => row.user_id === userId)
      .sort((a, b) => b.completed_at.localeCompare(a.completed_at))
      .slice(0, 20)
      .map((row) => {
        const quiz = db.quizzes.find((item) => item.id === row.quiz_id);
        const lesson = quiz ? db.lessons.find((item) => item.id === quiz.lesson_id) : undefined;
        const module = lesson
          ? db.modules.find((item) => item.id === lesson.module_id)
          : undefined;
        const course = module
          ? db.courses.find((item) => item.id === module.course_id)
          : undefined;
        return {
          id: row.id,
          quiz_title: quiz?.title ?? "—",
          course_title: course?.title ?? "—",
          score: row.score,
          total_questions: row.total_questions,
          completed_at: row.completed_at,
        };
      });
    const progressRows = db.progress.filter((row) => row.user_id === userId);
    return {
      profile: { ...profile, email: db.emails[userId] ?? null },
      enrollments,
      attempts,
      completed_lessons: progressRows.filter((row) => row.completed).length,
      tracked_lessons: progressRows.length,
      lesson_grants_count: db.lessonGrants.filter((row) => row.user_id === userId).length,
      grade_grants: db.gradeGrants
        .filter((row) => row.user_id === userId)
        .map((row) => ({
          grade_level: row.grade_level as 1 | 2 | 3,
          term: row.term,
        })),
    };
  },

  async adminStudentPerformance(userId): Promise<StudentPerformanceReport> {
    const db = readDb();
    requireAdmin(db);
    const attempts = db.attempts.filter((row) => row.user_id === userId);
    const skills = new Map<
      Question["skill_area"],
      { attempted: number; correct: number }
    >();
    attempts.forEach((attempt) => {
      const rows = attempt.review_snapshot?.length
        ? attempt.review_snapshot.map((row) => ({
            skill_area: row.skill_area,
            correct: row.is_correct,
          }))
        : db.questions
            .filter((question) => question.quiz_id === attempt.quiz_id)
            .map((question) => ({
              skill_area: question.skill_area,
              correct: attempt.answers[question.id] === question.correct_index,
            }));
      rows.forEach((row) => {
        const current = skills.get(row.skill_area) ?? {
          attempted: 0,
          correct: 0,
        };
        current.attempted += 1;
        if (row.correct) current.correct += 1;
        skills.set(row.skill_area, current);
      });
    });
    const skillRows = [...skills.entries()].map(([skill_area, row]) => ({
      skill_area,
      attempted: row.attempted,
      correct: row.correct,
      accuracy: row.attempted
        ? Math.round((row.correct / row.attempted) * 100)
        : 0,
    }));
    const percentages = attempts.map((attempt) =>
      attempt.total_questions
        ? Math.round((attempt.score / attempt.total_questions) * 100)
        : 0,
    );
    const completedLessons = db.progress.filter(
      (row) => row.user_id === userId && row.completed,
    ).length;
    return {
      attempts_count: attempts.length,
      average_score: percentages.length
        ? Math.round(
            percentages.reduce((sum, value) => sum + value, 0) /
              percentages.length,
          )
        : 0,
      best_score: percentages.length ? Math.max(...percentages) : 0,
      completed_lessons: completedLessons,
      skills: skillRows.sort((a, b) => b.accuracy - a.accuracy),
      weakest_skills: skillRows
        .filter((row) => row.attempted >= 2)
        .sort((a, b) => a.accuracy - b.accuracy)
        .slice(0, 2),
    };
  },

  async adminAnalyticsSummary(days = 30): Promise<AnalyticsSummary> {
    const db = readDb();
    requireAdmin(db);
    const since = Date.now() - Math.max(1, days) * 86_400_000;
    const rows = db.analyticsEvents.filter(
      (row) => new Date(row.created_at).getTime() >= since,
    );
    const counts: Record<string, number> = {};
    rows.forEach((row) => {
      counts[row.event_name] = (counts[row.event_name] ?? 0) + 1;
    });
    const unique = (eventName: string) =>
      new Set(
        rows
          .filter((row) => row.event_name === eventName)
          .map((row) => row.anonymous_id),
      ).size;
    const approved = new Set(
      db.notifications
        .filter(
          (row) =>
            row.kind === "account_approved" &&
            new Date(row.created_at).getTime() >= since,
        )
        .map((row) => row.user_id),
    ).size;
    return {
      days,
      events: counts,
      unique_visitors: unique("page_view"),
      funnel: {
        visitors: unique("page_view"),
        signup_started: unique("signup_started"),
        signup_created: unique("signup_created"),
        approved,
        code_redeemed: unique("code_redeem_success"),
        started_lesson: unique("lesson_started"),
        submitted_quiz: unique("quiz_submitted"),
      },
    };
  },

  async adminOverview(): Promise<AdminOverview> {
    const db = readDb();
    requireAdmin(db);
    const students = db.profiles.filter((profile) => profile.role === "student");
    const byGrade = new Map<number, number>();
    for (const student of students) {
      byGrade.set(student.grade_level, (byGrade.get(student.grade_level) ?? 0) + 1);
    }
    return {
      students_total: students.length,
      students_pending: students.filter((student) => student.status === "pending").length,
      students_active: students.filter((student) => student.status === "active").length,
      students_suspended: students.filter((student) => student.status === "suspended").length,
      enrollments_active: db.enrollments.filter((row) => row.status === "active").length,
      enrollments_revoked: db.enrollments.filter((row) => row.status === "revoked").length,
      codes_total: db.codes.length,
      codes_available: db.codes.filter(
        (row) =>
          !row.is_used &&
          row.is_active &&
          !(row.expires_at && new Date(row.expires_at) < new Date()),
      ).length,
      codes_used: db.codes.filter((row) => row.is_used).length,
      codes_disabled: db.codes.filter((row) => !row.is_used && !row.is_active).length,
      codes_expired: db.codes.filter(
        (row) =>
          !row.is_used &&
          row.is_active &&
          row.expires_at &&
          new Date(row.expires_at) < new Date(),
      ).length,
      courses_total: db.courses.length,
      courses_published: db.courses.filter((row) => row.is_published).length,
      lessons_total: db.lessons.length,
      quizzes_total: db.quizzes.length,
      questions_total: db.questions.length,
      attempts_total: db.attempts.length,
      by_grade: [...byGrade.entries()]
        .sort((a, b) => a[0] - b[0])
        .map(([grade, count]) => ({ grade_level: grade as 1 | 2 | 3, students: count })),
      recent_students: [...students]
        .sort((a, b) => b.created_at.localeCompare(a.created_at))
        .slice(0, 6)
        .map((student) => ({
          id: student.id,
          full_name: student.full_name,
          phone: student.phone,
          grade_level: student.grade_level,
          status: student.status,
          created_at: student.created_at,
        })),
      recent_attempts: [...db.attempts]
        .sort((a, b) => b.completed_at.localeCompare(a.completed_at))
        .slice(0, 6)
        .map((row) => {
          const profile = profileById(db, row.user_id);
          const quiz = db.quizzes.find((item) => item.id === row.quiz_id);
          return {
            id: row.id,
            full_name: profile?.full_name ?? "طالب",
            quiz_title: quiz?.title ?? "—",
            score: row.score,
            total_questions: row.total_questions,
            completed_at: row.completed_at,
          };
        }),
    };
  },

  async adminContentGaps(): Promise<AdminContentGaps> {
    const db = readDb();
    requireAdmin(db);
    const pdfLessons = db.lessons.filter((lesson) => lesson.lesson_type === "pdf");
    const videoLessons = db.lessons.filter(
      (lesson) => lesson.lesson_type === "explanation" || lesson.lesson_type === "homework_solution",
    );
    const quizLessonIds = new Set(db.quizzes.map((quiz) => quiz.lesson_id));
    const moduleCourse = new Map(db.modules.map((module) => [module.id, module.course_id]));
    const courses = db.courses.filter((course) => course.is_published);
    const quizCourses = new Set(
      db.lessons
        .filter((lesson) => quizLessonIds.has(lesson.id))
        .map((lesson) => moduleCourse.get(lesson.module_id))
        .filter(Boolean),
    );
    const previewCourses = new Set(
      db.lessons
        .filter((lesson) => lesson.is_free_preview)
        .map((lesson) => moduleCourse.get(lesson.module_id))
        .filter(Boolean),
    );
    const readinessCourses = db.courses.map((course) => {
      const courseModuleIds = db.modules
        .filter((module) => module.course_id === course.id)
        .map((module) => module.id);
      const courseLessons = db.lessons.filter((lesson) =>
        courseModuleIds.includes(lesson.module_id),
      );
      const missingVideo = courseLessons.filter(
        (lesson) =>
          (lesson.lesson_type === "explanation" ||
            lesson.lesson_type === "homework_solution") &&
          !lesson.video_ref,
      ).length;
      const missingPdf = courseLessons.filter(
        (lesson) => lesson.lesson_type === "pdf" && !lesson.pdf_url,
      ).length;
      const sampleVideos = courseLessons.filter(
        (lesson) =>
          lesson.video_ref?.includes("mdn.mozilla") ||
          lesson.video_ref?.includes("media.w3.org") ||
          lesson.video_ref?.includes("test-videos.co.uk"),
      ).length;
      const missingQuiz = !courseLessons.some((lesson) => quizLessonIds.has(lesson.id));
      return {
        course_id: course.id,
        title: course.title,
        is_published: course.is_published,
        missing_video: missingVideo,
        missing_pdf: missingPdf,
        missing_quiz: missingQuiz,
        sample_videos: sampleVideos,
        readiness_score: Math.max(
          0,
          100 -
            missingVideo * 12 -
            missingPdf * 8 -
            (missingQuiz ? 25 : 0),
        ),
      };
    });
    return {
      pdf_lessons: pdfLessons.length,
      pdf_missing: pdfLessons.filter((lesson) => !lesson.pdf_url).length,
      video_lessons: videoLessons.length,
      video_missing: videoLessons.filter((lesson) => !lesson.video_ref).length,
      sample_videos: videoLessons.filter(
        (lesson) =>
          lesson.video_ref?.includes("mdn.mozilla") ||
          lesson.video_ref?.includes("media.w3.org") ||
          lesson.video_ref?.includes("test-videos.co.uk"),
      ).length,
      published_courses: courses.length,
      courses_without_quiz: courses.filter((course) => !quizCourses.has(course.id)).length,
      courses_without_preview: courses.filter((course) => !previewCourses.has(course.id)).length,
      courses: readinessCourses,
    };
  },

  async adminApprovePendingStudents(): Promise<number> {
    const db = readDb();
    requireAdmin(db);
    let approved = 0;
    mutateDb((inner) => {
      inner.profiles.forEach((profile) => {
        if (profile.role !== "student" || profile.status !== "pending") return;
        profile.status = "active";
        profile.suspended_at = null;
        profile.suspended_reason = null;
        profile.active_session_id = null;
        inner.notifications.push({
          id: uid("notice"),
          user_id: profile.id,
          kind: "account_approved",
          title: "تم تفعيل حسابك",
          body: "أهلاً بيك في منصة المستر. حسابك جاهز ويمكنك تفعيل كود الكورس والبدء في التعلم.",
          read_at: null,
          created_at: now(),
        });
        approved += 1;
      });
    });
    return approved;
  },

  async adminSetStudentStatus(userId, status, reason): Promise<void> {
    const db = readDb();
    const admin = requireAdmin(db);
    if (userId === admin.id) throw new Error("تقدر تعدّل حسابك من صفحة إعداداتك.");
    mutateDb((inner) => {
      const profile = profileById(inner, userId);
      if (!profile) throw new Error("الطالب غير موجود.");
      if (profile.role !== "student") throw new Error("الإجراء ده للطلاب فقط.");
      const previousStatus = profile.status;
      profile.status = status;
      profile.suspended_at = status === "suspended" ? now() : null;
      profile.suspended_reason =
        status === "suspended" ? reason?.trim() || null : null;
      profile.active_session_id = status === "suspended" ? "suspended" : null;
      if (status === "active" && previousStatus !== "active") {
        inner.notifications.push({
          id: uid("notice"),
          user_id: userId,
          kind: "account_approved",
          title: "تم تفعيل حسابك",
          body: "أهلاً بيك في منصة المستر. حسابك جاهز ويمكنك تفعيل كود الكورس والبدء في التعلم.",
          read_at: null,
          created_at: now(),
        });
      }
    });
  },

  async adminUpdateStudent(userId, patch: AdminStudentPatch): Promise<void> {
    const db = readDb();
    requireAdmin(db);
    const phone = patch.phone?.trim();
    if (phone) {
      if (!/^[0-9]{10,15}$/.test(phone)) throw new Error("رقم الهاتف غير صحيح.");
      const taken = db.profiles.some(
        (profile) => profile.id !== userId && profile.phone === phone,
      );
      if (taken) throw new Error("رقم الهاتف مسجل بالفعل لطالب آخر.");
    }
    mutateDb((inner) => {
      const profile = profileById(inner, userId);
      if (!profile) throw new Error("الطالب غير موجود.");
      if (profile.role !== "student") throw new Error("الإجراء ده للطلاب فقط.");
      if (patch.full_name?.trim()) profile.full_name = patch.full_name.trim();
      if (phone) profile.phone = phone;
      if (patch.grade_level) profile.grade_level = patch.grade_level;
    });
  },

  async adminResetStudentSession(userId): Promise<void> {
    const db = readDb();
    requireAdmin(db);
    mutateDb((inner) => {
      const profile = profileById(inner, userId);
      if (!profile) throw new Error("الطالب غير موجود.");
      profile.active_session_id = "revoked";
    });
  },

  async adminListQuizzes(): Promise<AdminQuiz[]> {
    const db = readDb();
    requireAdmin(db);
    return db.quizzes.map((quiz) => {
      const lesson = db.lessons.find((item) => item.id === quiz.lesson_id);
      const module = lesson
        ? db.modules.find((item) => item.id === lesson.module_id)
        : undefined;
      const course = module
        ? db.courses.find((item) => item.id === module.course_id)
        : undefined;
      return {
        ...quiz,
        lesson_title: lesson?.title ?? "—",
        course_title: course?.title ?? "—",
        question_count: db.questions.filter((question) => question.quiz_id === quiz.id).length,
      };
    });
  },

  async adminListQuizLessons() {
    const db = readDb();
    requireAdmin(db);
    return db.lessons
      .filter((lesson) => lesson.lesson_type === "quiz")
      .map((lesson) => {
        const module = db.modules.find((item) => item.id === lesson.module_id);
        const course = module
          ? db.courses.find((item) => item.id === module.course_id)
          : undefined;
        return {
          lesson_id: lesson.id,
          title: lesson.title,
          module_title: module?.title ?? "—",
          course_title: course?.title ?? "—",
          has_quiz: db.quizzes.some((quiz) => quiz.lesson_id === lesson.id),
        };
      });
  },

  async adminSaveQuiz(input) {
    const db = readDb();
    requireAdmin(db);
    let saved: Quiz | null = null;
    mutateDb((inner) => {
      if (input.id) {
        const existing = inner.quizzes.find((quiz) => quiz.id === input.id);
        if (!existing) throw new Error("الكويز غير موجود.");
        existing.title = input.title ?? existing.title;
        existing.time_limit_minutes = input.time_limit_minutes ?? existing.time_limit_minutes;
        existing.passing_score = input.passing_score ?? existing.passing_score;
        saved = existing;
      } else {
        if (!input.lesson_id) throw new Error("اختر درس الكويز أولًا.");
        const lesson = inner.lessons.find((item) => item.id === input.lesson_id);
        if (!lesson) throw new Error("الدرس غير موجود.");
        const existing = inner.quizzes.find((quiz) => quiz.lesson_id === input.lesson_id);
        if (existing) {
          existing.title = input.title ?? existing.title;
          existing.time_limit_minutes = input.time_limit_minutes ?? existing.time_limit_minutes;
          existing.passing_score = input.passing_score ?? existing.passing_score;
          saved = existing;
        } else {
          const quiz: Quiz = {
            id: uid("q"),
            lesson_id: input.lesson_id,
            title: input.title?.trim() || lesson.title,
            time_limit_minutes: input.time_limit_minutes ?? 10,
            passing_score: input.passing_score ?? 60,
          };
          inner.quizzes.push(quiz);
          saved = quiz;
        }
      }
    });
    if (!saved) throw new Error("تعذّر حفظ الكويز.");
    return saved;
  },

  async adminListQuestions(quizId): Promise<Question[]> {
    const db = readDb();
    requireAdmin(db);
    return db.questions
      .filter((question) => question.quiz_id === quizId)
      .sort((a, b) => a.sort_order - b.sort_order);
  },

  async adminSaveQuestion(input) {
    const db = readDb();
    requireAdmin(db);
    let saved: Question | null = null;
    mutateDb((inner) => {
      if (input.id) {
        const existing = inner.questions.find((question) => question.id === input.id);
        if (!existing) throw new Error("السؤال غير موجود.");
        Object.assign(existing, {
          passage_text:
            input.passage_text !== undefined ? input.passage_text : existing.passage_text,
          question_text: input.question_text ?? existing.question_text,
          options: input.options ?? existing.options,
          correct_index: input.correct_index ?? existing.correct_index,
          explanation: input.explanation ?? existing.explanation,
          skill_area: input.skill_area ?? existing.skill_area,
          sort_order: input.sort_order ?? existing.sort_order,
        });
        saved = existing;
      } else {
        if (!input.quiz_id) throw new Error("اختر الكويز أولًا.");
        const question: Question = {
          id: uid("q_"),
          quiz_id: input.quiz_id,
          passage_text: input.passage_text ?? null,
          question_text: input.question_text?.trim() || "سؤال جديد",
          options: input.options ?? ["", "", "", ""],
          correct_index: input.correct_index ?? 0,
          explanation: input.explanation ?? "",
          skill_area: input.skill_area ?? "other",
          sort_order:
            input.sort_order ??
            Math.max(
              0,
              ...inner.questions
                .filter((item) => item.quiz_id === input.quiz_id)
                .map((item) => item.sort_order),
            ) + 1,
        };
        inner.questions.push(question);
        saved = question;
      }
    });
    if (!saved) throw new Error("تعذّر حفظ السؤال.");
    return saved;
  },

  async adminDeleteQuiz(quizId): Promise<void> {
    const db = readDb();
    requireAdmin(db);
    mutateDb((inner) => {
      if (
        inner.attempts.some((attempt) => attempt.quiz_id === quizId) ||
        inner.quizSessions.some((session) => session.quiz_id === quizId)
      ) {
        throw new Error("الكويز فيه محاولات أو جلسات طلاب. اقفله أو اتركه بدل حذفه.");
      }
      inner.quizzes = inner.quizzes.filter((quiz) => quiz.id !== quizId);
      const questionIds = new Set(
        inner.questions.filter((question) => question.quiz_id === quizId).map((q) => q.id),
      );
      inner.questions = inner.questions.filter((q) => !questionIds.has(q.id));
      inner.attempts = inner.attempts.filter((a) => a.quiz_id !== quizId);
    });
  },

  async adminDeleteQuestion(questionId) {
    const db = readDb();
    requireAdmin(db);
    mutateDb((inner) => {
      inner.questions = inner.questions.filter((question) => question.id !== questionId);
    });
  },
};

function buildReview(questions: Question[], answers: Record<string, number | null>) {
  return questions.map((question) => {
    const yourIndex = answers[question.id] ?? null;
    return {
      question_id: question.id,
      correct_index: question.correct_index,
      your_index: yourIndex,
      is_correct: yourIndex === question.correct_index,
      explanation: question.explanation,
      skill_area: question.skill_area,
    };
  });
}

export { DEMO_ACCOUNT_EMAILS };
