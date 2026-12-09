import type {
  AdminModule,
  AdminOverview,
  AdminContentGaps,
  AdminQuiz,
  AdminStudentDetail,
  AdminStudentPatch,
  AttemptResult,
  AnalyticsEventInput,
  AnalyticsSummary,
  ClientErrorInput,
  AuthUser,
  AccountStatus,
  CodeScope,
  CodeWithMeta,
  CourseAudienceRow,
  Course,
  CourseDetail,
  Enrollment,
  EnrollmentCode,
  EnrollmentWithCourse,
  LeaderboardEntry,
  Lesson,
  LessonBundle,
  LessonProgress,
  Module,
  Profile,
  Question,
  Quiz,
  QuizAttempt,
  RedeemResult,
  SignUpInput,
  SignUpResult,
  StudentSummary,
  CourseStat,
  QuizLessonOption,
  QuizSession,
  StudentPerformanceReport,
  UserNotification,
} from "@/types/database";

export type { AdminQuiz };

export interface CourseFilters {
  grade?: number;
  type?: string;
  includeUnpublished?: boolean;
}

export interface GenerateCodesInput {
  scope: CodeScope;
  quantity: number;
  batch_name: string;
  course_id?: string | null;
  lesson_id?: string | null;
  grade_level?: number | null;
  term?: number | null;
  expires_at?: string | null;
}

export interface ProgressInput {
  lesson_id: string;
  completed: boolean;
  last_position_seconds: number;
}

export interface AdminStudentQuery {
  search?: string;
  grade?: number | null;
  status?: AccountStatus | null;
  page?: number;
  pageSize?: number;
}

export interface AdminCodeQuery {
  search?: string;
  scope?: CodeScope | "all";
  status?: "all" | "available" | "used" | "disabled" | "expired";
  page?: number;
  pageSize?: number;
}

export interface AdminCodeSummary {
  total: number;
  available: number;
  used: number;
  disabled: number;
  expired: number;
}

export interface Paginated<T> {
  items: T[];
  total: number;
  page: number;
  pageSize: number;
}

export interface PlatformApi {
  mode: "demo" | "live";

  getCurrentUser(): Promise<AuthUser | null>;
  onAuthChange(callback: (user: AuthUser | null) => void): () => void;
  signIn(email: string, password: string): Promise<AuthUser>;
  signUp(input: SignUpInput): Promise<SignUpResult>;
  signOut(): Promise<void>;
  updatePassword(password: string): Promise<void>;
  updateProfile(patch: {
    full_name?: string;
    phone?: string;
    grade_level?: number;
  }): Promise<AuthUser>;
  setActiveSession(profileId: string, sessionId: string): Promise<void>;
  subscribeSession(
    profileId: string,
    callback: (activeSessionId: string | null) => void,
  ): () => void;

  listCourses(filters?: CourseFilters): Promise<Course[]>;
  listCourseStats(): Promise<CourseStat[]>;
  getCourseDetail(courseId: string, userId: string | null): Promise<CourseDetail | null>;
  getMyEnrollments(userId: string): Promise<EnrollmentWithCourse[]>;
  getMyLapsedEnrollments(userId: string): Promise<EnrollmentWithCourse[]>;
  getEnrollment(userId: string, courseId: string): Promise<Enrollment | null>;
  redeemCode(code: string): Promise<RedeemResult>;

  getLessonBundle(lessonId: string): Promise<LessonBundle | null>;
  getMyProgress(userId: string): Promise<LessonProgress[]>;
  saveProgress(input: ProgressInput): Promise<LessonProgress>;
  getMyAttempts(userId: string): Promise<QuizAttempt[]>;
  startQuizSession(quizId: string): Promise<QuizSession>;
  submitQuizAttempt(input: {
    sessionId: string;
    answers: Record<string, number | null>;
  }): Promise<AttemptResult>;
  getLeaderboard(grade?: number): Promise<LeaderboardEntry[]>;
  recordAnalyticsEvent(input: AnalyticsEventInput): Promise<void>;
  getMyNotifications(userId: string): Promise<UserNotification[]>;
  markNotificationRead(notificationId: string): Promise<void>;
  recordClientError(input: ClientErrorInput): Promise<void>;

  adminListCourses(): Promise<Course[]>;
  adminSaveCourse(course: Partial<Course> & { id?: string }): Promise<Course>;
  adminDeleteCourse(courseId: string): Promise<void>;
  adminGetCourseContent(courseId: string): Promise<AdminModule[]>;
  adminSaveModule(module: Partial<Module> & { id?: string }): Promise<Module>;
  adminDeleteModule(moduleId: string): Promise<void>;
  adminSaveLesson(lesson: Partial<Lesson> & { id?: string }): Promise<Lesson>;
  adminDeleteLesson(lessonId: string): Promise<void>;

  adminListCodes(query?: AdminCodeQuery): Promise<Paginated<CodeWithMeta>>;
  adminCodesSummary(): Promise<AdminCodeSummary>;
  adminGenerateCodes(input: GenerateCodesInput): Promise<EnrollmentCode[]>;
  adminDeleteCode(codeId: string): Promise<void>;
  adminSetCodeActive(codeId: string, active: boolean): Promise<void>;

  adminCourseAudience(courseId: string): Promise<CourseAudienceRow[]>;
  adminSetCourseBlock(
    userId: string,
    courseId: string,
    blocked: boolean,
    reason?: string | null,
  ): Promise<void>;
  uploadCourseMedia(file: File, folder: "covers" | "pdfs"): Promise<string>;
  getMediaUrl(ref: string): Promise<string>;

  adminListStudents(): Promise<StudentSummary[]>;
  adminSearchStudents(query: AdminStudentQuery): Promise<Paginated<StudentSummary>>;
  adminStudentDetail(userId: string): Promise<AdminStudentDetail>;
  adminStudentPerformance(userId: string): Promise<StudentPerformanceReport>;
  adminAnalyticsSummary(days?: number): Promise<AnalyticsSummary>;
  adminOverview(): Promise<AdminOverview>;
  adminContentGaps(): Promise<AdminContentGaps>;
  adminApprovePendingStudents(): Promise<number>;
  adminSetStudentStatus(
    userId: string,
    status: AccountStatus,
    reason?: string | null,
  ): Promise<void>;
  adminUpdateStudent(userId: string, patch: AdminStudentPatch): Promise<void>;
  adminResetStudentSession(userId: string): Promise<void>;
  adminSetStudentPassword(userId: string, password: string): Promise<void>;
  adminSetEnrollment(
    userId: string,
    courseId: string,
    active: boolean,
  ): Promise<void>;

  adminListQuizzes(): Promise<AdminQuiz[]>;
  adminListQuizLessons(): Promise<QuizLessonOption[]>;
  adminSaveQuiz(quiz: Partial<Quiz> & { id?: string }): Promise<Quiz>;
  adminListQuestions(quizId: string): Promise<Question[]>;
  adminSaveQuestion(question: Partial<Question> & { id?: string }): Promise<Question>;
  adminDeleteQuestion(questionId: string): Promise<void>;
  adminDeleteQuiz(quizId: string): Promise<void>;
}

export type { Enrollment, EnrollmentCode, Profile, Question, Quiz, StudentSummary };
