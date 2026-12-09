export type GradeLevel = 1 | 2 | 3;
export type Role = "student" | "admin";
export type AccountStatus = "pending" | "active" | "suspended";
export type CodeScope = "lesson" | "course" | "term" | "grade";
export type CourseType =
  | "foundation"
  | "unit"
  | "workshop"
  | "final_revision"
  | "annual";
export type VideoProvider = "youtube_unlisted" | "r2" | "bunny";
export type LessonType = "explanation" | "homework_solution" | "pdf" | "quiz";
export type EnrollmentSource = "code" | "manual_admin" | "free";
export type EnrollmentStatus = "active" | "revoked";
export type QuestionSkill =
  | "grammar"
  | "vocabulary"
  | "reading"
  | "writing"
  | "other";
export type QuizSessionStatus = "active" | "submitted" | "expired";

export interface Profile {
  id: string;
  full_name: string;
  phone: string;
  grade_level: GradeLevel;
  role: Role;
  status: AccountStatus;
  suspended_at: string | null;
  suspended_reason: string | null;
  active_session_id: string | null;
  created_at: string;
}

export interface AuthUser extends Profile {
  email: string;
}

export interface Course {
  id: string;
  title: string;
  description: string | null;
  grade_level: GradeLevel;
  course_type: CourseType;
  thumbnail_url: string | null;
  is_free: boolean;
  is_published: boolean;
  /** Legacy database field. Never display or collect a price in the UI. */
  price_display?: number | null;
  term: 1 | 2 | null;
  sort_order: number;
  created_at: string;
}

export interface Module {
  id: string;
  course_id: string;
  title: string;
  sort_order: number;
}

export interface Lesson {
  id: string;
  module_id: string;
  title: string;
  lesson_type: LessonType;
  video_provider: VideoProvider;
  video_ref: string | null;
  pdf_url: string | null;
  duration_minutes: number;
  is_free_preview: boolean;
  sort_order: number;
}

export interface Enrollment {
  id: string;
  user_id: string;
  course_id: string;
  source: EnrollmentSource;
  status: EnrollmentStatus;
  enrolled_at: string;
  expires_at: string | null;
}

export interface EnrollmentCode {
  id: string;
  code: string;
  course_id: string | null;
  scope: CodeScope;
  lesson_id: string | null;
  grade_level: GradeLevel | null;
  term: number | null;
  batch_name: string | null;
  is_active: boolean;
  is_used: boolean;
  used_by: string | null;
  used_at: string | null;
  expires_at: string | null;
  created_at: string;
}

export interface Quiz {
  id: string;
  lesson_id: string;
  title: string;
  time_limit_minutes: number;
  passing_score: number;
}

export interface Question {
  id: string;
  quiz_id: string;
  passage_text: string | null;
  question_text: string;
  options: string[];
  correct_index: number;
  explanation: string;
  skill_area: QuestionSkill;
  sort_order: number;
}

export type PublicQuestion = Omit<Question, "correct_index" | "explanation">;

export interface QuizAttempt {
  id: string;
  user_id: string;
  quiz_id: string;
  session_id: string | null;
  attempt_no: number;
  score: number;
  total_questions: number;
  answers: Record<string, number | null>;
  review_snapshot?: QuestionReview[] | null;
  completed_at: string;
}

export interface QuizSession {
  id: string;
  user_id: string;
  quiz_id: string;
  attempt_no: number;
  started_at: string;
  expires_at: string;
  server_now: string;
  status: QuizSessionStatus;
  attempts_used: number;
  attempts_left: number;
}

export interface LessonProgress {
  user_id: string;
  lesson_id: string;
  completed: boolean;
  last_position_seconds: number;
  updated_at: string;
}

/* ---------- View models ---------- */

export interface OutlineLesson {
  id: string;
  title: string;
  lesson_type: LessonType;
  duration_minutes: number;
  is_free_preview: boolean;
  sort_order: number;
  has_quiz: boolean;
  quiz_id: string | null;
  can_open: boolean;
}

export interface OutlineModule {
  id: string;
  title: string;
  sort_order: number;
  lessons: OutlineLesson[];
}

export interface CourseDetail extends Course {
  modules: OutlineModule[];
  enrolled: boolean;
  has_access: boolean;
  is_admin: boolean;
  blocked?: boolean;
  blocked_reason?: string | null;
  stats: { total_lessons: number; total_minutes: number };
}

export interface EnrollmentWithCourse extends Enrollment {
  course: Course;
}

export interface CourseStat {
  course_id: string;
  total_lessons: number;
  total_minutes: number;
  total_quizzes: number;
}

export interface QuizForStudent extends Quiz {
  questions: PublicQuestion[];
}

export interface LessonBundle {
  lesson: Lesson;
  course: Course;
  module_title: string;
  quiz: QuizForStudent | null;
  progress: LessonProgress | null;
}

export interface QuestionReview {
  question_id: string;
  correct_index: number;
  your_index: number | null;
  is_correct: boolean;
  explanation: string;
  skill_area: QuestionSkill;
}

export interface AttemptResult {
  attempt: QuizAttempt;
  review: QuestionReview[];
}

export interface SkillPerformance {
  skill_area: QuestionSkill;
  attempted: number;
  correct: number;
  accuracy: number;
}

export interface StudentPerformanceReport {
  attempts_count: number;
  average_score: number;
  best_score: number;
  completed_lessons: number;
  skills: SkillPerformance[];
  weakest_skills: SkillPerformance[];
}

export interface LeaderboardEntry {
  user_id: string;
  full_name: string;
  grade_level: GradeLevel;
  points: number;
  quizzes_taken: number;
  average_score: number;
}

export interface CodeWithMeta extends EnrollmentCode {
  course_title: string;
  lesson_title: string | null;
  target_label: string;
  used_by_name: string | null;
}

export interface StudentSummary extends Profile {
  enrollments: EnrollmentWithCourse[];
  attempts_count: number;
  average_score: number;
  completed_lessons: number;
}

export interface AdminOverviewRecentStudent {
  id: string;
  full_name: string;
  phone: string;
  grade_level: GradeLevel;
  status: AccountStatus;
  created_at: string;
}

export interface AdminOverviewRecentAttempt {
  id: string;
  full_name: string;
  quiz_title: string;
  score: number;
  total_questions: number;
  completed_at: string;
}

export interface AdminContentGaps {
  pdf_lessons: number;
  pdf_missing: number;
  video_lessons: number;
  video_missing: number;
  sample_videos: number;
  published_courses: number;
  courses_without_quiz: number;
  courses_without_preview: number;
  courses: ContentReadinessCourse[];
}

export interface ContentReadinessCourse {
  course_id: string;
  title: string;
  is_published: boolean;
  missing_video: number;
  missing_pdf: number;
  missing_quiz: boolean;
  sample_videos: number;
  readiness_score: number;
}

export interface AnalyticsEventInput {
  event_name:
    | "page_view"
    | "signup_started"
    | "signup_created"
    | "login_success"
    | "course_viewed"
    | "code_redeem_attempt"
    | "code_redeem_success"
    | "lesson_started"
    | "lesson_completed"
    | "quiz_started"
    | "quiz_submitted"
    | "admin_approved";
  anonymous_id: string;
  path: string;
  metadata?: Record<string, string | number | boolean | null>;
}

export interface AnalyticsEventRecord extends AnalyticsEventInput {
  id: string;
  created_at: string;
}

export interface UserNotification {
  id: string;
  user_id: string;
  kind: "account_approved" | "system";
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface ClientErrorInput {
  message: string;
  stack?: string | null;
  path?: string;
  context?: Record<string, string | number | boolean | null>;
}

export interface AnalyticsSummary {
  days: number;
  events: Record<string, number>;
  unique_visitors: number;
  funnel: {
    visitors: number;
    signup_started: number;
    signup_created: number;
    approved: number;
    code_redeemed: number;
    started_lesson: number;
    submitted_quiz: number;
  };
}

export interface AdminOverview {
  students_total: number;
  students_pending: number;
  students_active: number;
  students_suspended: number;
  enrollments_active: number;
  enrollments_revoked: number;
  codes_total: number;
  codes_available: number;
  codes_used: number;
  codes_disabled: number;
  codes_expired: number;
  courses_total: number;
  courses_published: number;
  lessons_total: number;
  quizzes_total: number;
  questions_total: number;
  attempts_total: number;
  by_grade: Array<{ grade_level: GradeLevel; students: number }>;
  recent_students: AdminOverviewRecentStudent[];
  recent_attempts: AdminOverviewRecentAttempt[];
}

export interface AdminStudentEnrollment {
  id: string;
  course_id: string;
  course_title: string;
  grade_level: GradeLevel;
  source: EnrollmentSource;
  status: EnrollmentStatus;
  enrolled_at: string;
  expires_at: string | null;
}

export interface AdminStudentAttempt {
  id: string;
  quiz_title: string;
  course_title: string;
  score: number;
  total_questions: number;
  completed_at: string;
}

export interface AdminGradeGrant {
  grade_level: GradeLevel;
  term: number;
}

export interface AdminStudentDetail {
  profile: Profile & { email: string | null };
  enrollments: AdminStudentEnrollment[];
  attempts: AdminStudentAttempt[];
  completed_lessons: number;
  tracked_lessons: number;
  lesson_grants_count: number;
  grade_grants: AdminGradeGrant[];
}

export interface CourseAudienceRow {
  user_id: string;
  full_name: string;
  phone: string;
  grade_level: GradeLevel;
  status: AccountStatus;
  enrolled: boolean;
  blocked: boolean;
  blocked_reason: string | null;
  completed_lessons: number;
  tracked_lessons: number;
  last_activity: string | null;
}

export interface AdminStudentPatch {
  full_name?: string;
  phone?: string;
  grade_level?: GradeLevel;
}

export interface AdminQuiz extends Quiz {
  lesson_title: string;
  course_title: string;
  question_count: number;
}

export interface AdminModule extends Module {
  lessons: Lesson[];
}

export interface QuizLessonOption {
  lesson_id: string;
  title: string;
  module_title: string;
  course_title: string;
  has_quiz: boolean;
}

export interface RedeemResult {
  success: boolean;
  scope?: CodeScope;
  course_id?: string;
  lesson_id?: string;
  grade_level?: GradeLevel;
  term?: number | null;
  error?: RedeemError;
}

export type RedeemError =
  | "not_found"
  | "used"
  | "expired"
  | "already_enrolled"
  | "unauthenticated"
  | "suspended"
  | "pending"
  | "disabled"
  | "unavailable"
  | "unknown";

export const REDEEM_ERROR_MESSAGES: Record<RedeemError, string> = {
  not_found: "الكود غير صحيح. راجع الحروف والأرقام وجرب تاني.",
  used: "الكود ده مستخدم بالفعل. تواصل مع الدعم لو في مشكلة.",
  expired: "انتهت صلاحية الكود. اطلب كود جديد من الدعم.",
  already_enrolled: "أنت مشترك في الكورس ده بالفعل.",
  unauthenticated: "سجّل الدخول الأول عشان تفعّل الكود.",
  suspended: "حسابك موقوف حاليًا، تواصل مع الدعم لإعادة تفعيله.",
  pending: "حسابك لسه في انتظار موافقة الإدارة.",
  disabled: "الكود متوقف حاليًا. تواصل مع الدعم لتفعيله.",
  unavailable: "الكورس غير متاح للتفعيل حاليًا. الكود لسه صالح — تواصل مع الدعم.",
  unknown: "حصلت مشكلة غير متوقعة. جرب تاني بعد لحظات.",
};

export interface SignUpInput {
  full_name: string;
  phone: string;
  grade_level: GradeLevel;
  email: string;
  password: string;
}

export interface SignUpResult {
  user: AuthUser | null;
  needsEmailConfirmation: boolean;
  needsApproval: boolean;
}
