import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  Clock3,
  FileText,
  GraduationCap,
  KeyRound,
  ListChecks,
  ShieldAlert,
  TriangleAlert,
  Trophy,
  UserCheck,
  Users,
  UserX,
  Video,
} from "lucide-react";
import { AdminHeader, AdminStat } from "@/components/admin/AdminHeader";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { queryKeys } from "@/hooks/useCourses";
import { data } from "@/lib/data";
import {
  GRADE_LABELS,
  GRADE_SHORT,
  cn,
  formatDate,
  formatNumber,
  initials,
  percent,
} from "@/lib/utils";

const quickActions = [
  {
    to: "/admin/students",
    label: "إدارة الطلاب",
    hint: "تعديل البيانات، إيقاف الحساب، إنهاء الجلسة",
    icon: Users,
    tone: "bg-primary-soft text-primary-text",
  },
  {
    to: "/admin/codes",
    label: "توليد أكواد",
    hint: "دفعة أكواد جديدة وتصديرها CSV",
    icon: KeyRound,
    tone: "bg-gold-soft text-gold-text",
  },
  {
    to: "/admin/courses",
    label: "المحتوى والدروس",
    hint: "كورسات، وحدات، دروس وملفات PDF",
    icon: BookOpen,
    tone: "bg-success-soft text-success-text",
  },
  {
    to: "/admin/quizzes",
    label: "بنك الأسئلة",
    hint: "كويزات، قطع Comprehension وتصحيح آلي",
    icon: ListChecks,
    tone: "bg-muted text-foreground",
  },
];

export function AdminOverview() {
  const { data: overview, isLoading, isError, refetch } = useQuery({
    queryKey: queryKeys.adminOverview,
    queryFn: () => data.adminOverview(),
  });
  const { data: gaps } = useQuery({
    queryKey: queryKeys.adminContentGaps,
    queryFn: () => data.adminContentGaps(),
  });

  if (isLoading) {
    return (
      <div>
        <AdminHeader eyebrow="نظرة عامة" title="لوحة الإدارة" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => (
            <Skeleton key={index} className="h-[68px] rounded-xl" />
          ))}
        </div>
        <Skeleton className="mt-4 h-72 rounded-2xl" />
      </div>
    );
  }

  if (isError || !overview) {
    return (
      <div>
        <AdminHeader eyebrow="نظرة عامة" title="لوحة الإدارة" />
        <Card className="p-8 text-center">
          <p className="text-sm font-semibold">تعذّر تحميل بيانات اللوحة</p>
          <p className="mt-1 text-xs text-muted-foreground">
            تأكد من الاتصال بالإنترنت وجرّب تاني.
          </p>
          <Button className="mt-4" size="sm" onClick={() => void refetch()}>
            إعادة المحاولة
          </Button>
        </Card>
      </div>
    );
  }

  const maxGrade = Math.max(1, ...overview.by_grade.map((row) => row.students));

  return (
    <div>
      <AdminHeader
        eyebrow="نظرة عامة"
        title="لوحة الإدارة"
        description="صورة كاملة عن المنصة: الطلاب، الاشتراكات، الأكواد، والمحتوى — من مكان واحد."
      />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminStat
          label="إجمالي الطلاب"
          value={formatNumber(overview.students_total)}
          icon={Users}
        />
        <AdminStat
          label="في انتظار الموافقة"
          value={formatNumber(overview.students_pending)}
          icon={Clock3}
          tone="gold"
        />
        <AdminStat
          label="حسابات نشطة"
          value={formatNumber(overview.students_active)}
          icon={UserCheck}
          tone="success"
        />
        <AdminStat
          label="حسابات موقوفة"
          value={formatNumber(overview.students_suspended)}
          icon={UserX}
          tone="danger"
        />
        <AdminStat
          label="اشتراكات فعّالة"
          value={formatNumber(overview.enrollments_active)}
          icon={BookOpen}
          tone="gold"
        />
        <AdminStat
          label="أكواد متاحة"
          value={formatNumber(overview.codes_available)}
          icon={KeyRound}
          tone="gold"
        />
        <AdminStat
          label="كورسات منشورة"
          value={`${formatNumber(overview.courses_published)} / ${formatNumber(overview.courses_total)}`}
          icon={GraduationCap}
        />
        <AdminStat
          label="كويزات ومحاولات"
          value={`${formatNumber(overview.quizzes_total)} / ${formatNumber(overview.attempts_total)}`}
          icon={Trophy}
        />

      </div>

      {gaps ? (
        <Card className="mt-4 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold">جاهزية المحتوى</h2>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                الأرقام دي بتوريك اللي لسه محتاج رفع أو تأليف قبل ما الطلبة يوصلوا له.
              </p>
            </div>
            <Badge variant={gaps.pdf_missing + gaps.courses_without_quiz > 0 ? "gold" : "success"}>
              <TriangleAlert className="size-3" />
              {gaps.pdf_missing + gaps.courses_without_quiz > 0 ? "محتاج استكمال" : "جاهز"}
            </Badge>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2 lg:grid-cols-4">
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <FileText className="size-3.5" />
                ملخصات PDF ناقصة
              </span>
              <p className="mt-1 font-en text-lg font-extrabold">
                {formatNumber(gaps.pdf_missing)}
                <span className="text-xs font-medium text-muted-foreground">
                  {" "}
                  / {formatNumber(gaps.pdf_lessons)}
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <Video className="size-3.5" />
                دروس بدون فيديو
              </span>
              <p className="mt-1 font-en text-lg font-extrabold">
                {formatNumber(gaps.video_missing)}
                <span className="text-xs font-medium text-muted-foreground">
                  {" "}
                  / {formatNumber(gaps.video_lessons)}
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <ListChecks className="size-3.5" />
                كورسات بدون كويز
              </span>
              <p className="mt-1 font-en text-lg font-extrabold">
                {formatNumber(gaps.courses_without_quiz)}
                <span className="text-xs font-medium text-muted-foreground">
                  {" "}
                  / {formatNumber(gaps.published_courses)}
                </span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/40 p-3">
              <span className="flex items-center gap-1.5 text-[10px] text-muted-foreground">
                <BookOpen className="size-3.5" />
                فيديوهات عينة
              </span>
              <p className="mt-1 font-en text-lg font-extrabold">
                {formatNumber(gaps.sample_videos)}
                <span className="text-xs font-medium text-muted-foreground"> درس</span>
              </p>
            </div>
          </div>

          {gaps.courses?.length ? (
            <div className="mt-3 rounded-xl border border-border bg-muted/30 p-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-bold">أولوية استكمال المحتوى</p>
                <span className="text-[10px] text-muted-foreground">
                  تحذير فقط — النشر متاح
                </span>
              </div>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {[...gaps.courses]
                  .sort((a, b) => a.readiness_score - b.readiness_score)
                  .slice(0, 4)
                  .map((course) => (
                    <div
                      key={course.course_id}
                      className="rounded-lg border border-border bg-card p-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="min-w-0 truncate text-[11px] font-semibold">
                          {course.title}
                        </p>
                        <span
                          className={cn(
                            "shrink-0 font-en text-[10px] font-bold",
                            course.readiness_score >= 80
                              ? "text-success-text"
                              : course.readiness_score >= 50
                                ? "text-gold-text"
                                : "text-danger",
                          )}
                        >
                          {course.readiness_score}%
                        </span>
                      </div>
                      <p className="mt-1 text-[10px] text-muted-foreground">
                        فيديو ناقص {course.missing_video} • PDF ناقص{" "}
                        {course.missing_pdf}
                        {course.missing_quiz ? " • بدون كويز" : ""}
                      </p>
                    </div>
                  ))}
              </div>
            </div>
          ) : null}

          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" asChild>
              <Link to="/admin/courses">افتح المحتوى والدروس</Link>
            </Button>
            <Button size="sm" variant="outline" asChild>
              <Link to="/admin/quizzes">بنك الأسئلة</Link>
            </Button>
          </div>
        </Card>
      ) : null}

      <div className="mt-4 grid gap-4 lg:grid-cols-3">
        <Card className="p-4 lg:col-span-1">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">توزيع الطلاب على الصفوف</h2>
            <GraduationCap className="size-4 text-primary-text" />
          </div>
          <div className="mt-4 space-y-3">
            {overview.by_grade.length === 0 ? (
              <p className="text-xs text-muted-foreground">لسه مفيش طلاب مسجلين.</p>
            ) : (
              overview.by_grade.map((row) => (
                <div key={row.grade_level}>
                  <div className="flex items-center justify-between text-[11px]">
                    <span className="font-medium">{GRADE_LABELS[row.grade_level]}</span>
                    <span className="font-en font-bold">{formatNumber(row.students)}</span>
                  </div>
                  <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full bg-primary"
                      style={{ width: `${percent(row.students, maxGrade)}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="mt-5 rounded-xl border border-border bg-muted/40 p-3">
            <div className="flex items-center gap-2 text-[11px] font-semibold">
              <ShieldAlert className="size-3.5 text-gold-text" />
              أكواد مستخدمة
            </div>
            <p className="mt-1 font-en text-lg font-extrabold">
              {formatNumber(overview.codes_used)}
              <span className="ms-1 text-[10px] font-medium text-muted-foreground">
                من {formatNumber(overview.codes_total)}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              متوقفة: {formatNumber(overview.codes_disabled)} • منتهية:{" "}
              {formatNumber(overview.codes_expired)}
            </p>
          </div>
        </Card>

        <Card className="p-4 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">أحدث الطلاب</h2>
            <Link
              to="/admin/students"
              className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary-text hover:underline"
            >
              الكل
              <ArrowLeft className="size-3" />
            </Link>
          </div>
          <div className="mt-3 divide-y divide-border">
            {overview.recent_students.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                لسه مفيش طلاب سجّلوا على المنصة.
              </p>
            ) : (
              overview.recent_students.map((student) => (
                <div key={student.id} className="flex items-center gap-3 py-2.5">
                  <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-soft text-[10px] font-bold text-primary-text">
                    {initials(student.full_name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold">{student.full_name}</p>
                    <p className="mt-0.5 font-en text-[10px] text-muted-foreground" dir="ltr">
                      {student.phone}
                    </p>
                  </div>
                  <Badge variant="secondary">{GRADE_SHORT[student.grade_level]}</Badge>
                  <span
                    className={cn(
                      "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold",
                      student.status === "active"
                        ? "bg-success-soft text-success-text"
                        : student.status === "pending"
                          ? "bg-gold-soft text-gold-text"
                          : "bg-danger/10 text-danger",
                    )}
                  >
                    {student.status === "active"
                      ? "نشط"
                      : student.status === "pending"
                        ? "قيد المراجعة"
                        : "موقوف"}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Card className="p-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold">آخر محاولات الكويزات</h2>
            <Trophy className="size-4 text-gold-text" />
          </div>
          <div className="mt-3 divide-y divide-border">
            {overview.recent_attempts.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                مفيش محاولات لسه.
              </p>
            ) : (
              overview.recent_attempts.map((attempt) => (
                <div key={attempt.id} className="flex items-center gap-3 py-2.5">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold">{attempt.full_name}</p>
                    <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                      {attempt.quiz_title} • {formatDate(attempt.completed_at)}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "font-en text-xs font-extrabold",
                      percent(attempt.score, attempt.total_questions) >= 60
                        ? "text-success-text"
                        : "text-danger",
                    )}
                  >
                    {attempt.score}/{attempt.total_questions}
                  </span>
                </div>
              ))
            )}
          </div>
        </Card>

        <Card className="p-4">
          <h2 className="text-sm font-bold">إجراءات سريعة</h2>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            {quickActions.map((action) => (
              <Link
                key={action.to}
                to={action.to}
                className="group flex items-start gap-2.5 rounded-xl border border-border p-3 transition hover:border-primary/30 hover:bg-primary-soft/30"
              >
                <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", action.tone)}>
                  <action.icon className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-xs font-semibold">{action.label}</span>
                  <span className="mt-0.5 block text-[10px] leading-relaxed text-muted-foreground">
                    {action.hint}
                  </span>
                </span>
              </Link>
            ))}
          </div>
        </Card>
      </div>
    </div>
  );
}
