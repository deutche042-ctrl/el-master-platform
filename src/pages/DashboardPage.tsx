import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQueries } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  CalendarDays,
  Check,
  Clock,
  GraduationCap,
  KeyRound,
  ListChecks,
  Loader2,
  Play,
  Sparkles,
  Target,
  Zap,
} from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/common/EmptyState";
import { ProgressRing } from "@/components/common/ProgressRing";
import { Reveal } from "@/components/common/SectionHeading";
import { useAuth } from "@/hooks/useAuth";
import {
  queryKeys,
  useCourseStats,
  useCourses,
  useMyAttempts,
  useMyEnrollments,
  useMyLapsedEnrollments,
  useMyProgress,
} from "@/hooks/useCourses";
import { data } from "@/lib/data";
import { toast } from "sonner";
import { SUPPORT_WHATSAPP } from "@/lib/supabase";
import type { CourseDetail } from "@/types/database";
import {
  COURSE_GRADIENTS,
  COURSE_TYPE_LABELS,
  GRADE_LABELS,
  GRADE_SHORT,
  cn,
  formatDate,
  formatNumber,
  percent,
  scoreTone,
  whatsappUrl,
} from "@/lib/utils";

export function DashboardPage() {
  const { user } = useAuth();
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const savePassword = async () => {
    if (newPassword.length < 8) {
      toast.error("كلمة المرور لازم تكون 8 أحرف على الأقل.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("كلمتا المرور غير متطابقتين.");
      return;
    }
    setSavingPassword(true);
    try {
      await data.updatePassword(newPassword);
      toast.success("تم تغيير كلمة المرور");
      setPasswordOpen(false);
      setNewPassword("");
      setConfirmPassword("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر تغيير كلمة المرور.");
    } finally {
      setSavingPassword(false);
    }
  };
  const {
    data: enrollments = [],
    isLoading: enrollmentsLoading,
    isError: enrollmentsFailed,
    refetch: refetchEnrollments,
  } = useMyEnrollments(user?.id);
  const { data: lapsed = [] } = useMyLapsedEnrollments(user?.id);
  const { data: progress = [], isLoading: progressLoading } = useMyProgress(user?.id);
  const { data: attempts = [], isLoading: attemptsLoading } = useMyAttempts(user?.id);
  const { data: courses = [], isLoading: coursesLoading } = useCourses();
  const { data: stats = [], isLoading: statsLoading } = useCourseStats();

  const statsMap = useMemo(
    () => new Map(stats.map((stat) => [stat.course_id, stat])),
    [stats],
  );

  const myCourses = useMemo(() => {
    const enrolled = enrollments.map((row) => row.course);
    const freebies = courses.filter(
      (course) => course.is_free && !enrolled.some((item) => item.id === course.id),
    );
    return [...enrolled, ...freebies];
  }, [enrollments, courses]);

  const detailQueries = useQueries({
    queries: myCourses.map((course) => ({
      queryKey: [...queryKeys.course(course.id), user?.id],
      queryFn: () => data.getCourseDetail(course.id, user?.id ?? null),
      enabled: Boolean(user?.id),
    })),
  });

  const details = detailQueries
    .map((query) => query.data)
    .filter((detail): detail is CourseDetail => Boolean(detail));

  const detailsLoading = detailQueries.some((query) => query.isLoading);
  const statsPending =
    enrollmentsLoading ||
    progressLoading ||
    attemptsLoading ||
    coursesLoading ||
    statsLoading ||
    detailsLoading;

  const expiringSoon = useMemo(
    () =>
      enrollments
        .filter((row) => {
          if (!row.expires_at) return false;
          const days = Math.ceil(
            (new Date(row.expires_at).getTime() - Date.now()) / 86_400_000,
          );
          return days >= 0 && days <= 7;
        })
        .map((row) => ({
          course: row.course,
          days: Math.max(
            0,
            Math.ceil((new Date(row.expires_at as string).getTime() - Date.now()) / 86_400_000),
          ),
        }))
        .sort((a, b) => a.days - b.days),
    [enrollments],
  );

  const progressByLesson = useMemo(
    () => new Map(progress.map((row) => [row.lesson_id, row])),
    [progress],
  );

  const courseCards = useMemo(
    () =>
      myCourses.map((course) => {
        const detail = details.find((item) => item.id === course.id);
        const lessons = detail?.modules.flatMap((module) => module.lessons) ?? [];
        const completedLessons = lessons.filter(
          (lesson) => progressByLesson.get(lesson.id)?.completed,
        );
        const nextLesson = lessons.find(
          (lesson) => !progressByLesson.get(lesson.id)?.completed,
        );
        const lastTouched = lessons.reduce((max, lesson) => {
          const row = progressByLesson.get(lesson.id);
          if (!row || row.completed) return max;
          return Math.max(max, +new Date(row.updated_at));
        }, 0);
        const total = lessons.length || statsMap.get(course.id)?.total_lessons || 0;
        return {
          course,
          detail,
          lessons,
          completed: completedLessons.length,
          total,
          nextLesson,
          lastTouched,
          pct: percent(completedLessons.length, total),
        };
      }),
    [myCourses, details, progressByLesson, statsMap],
  );

  const totalLessons = courseCards.reduce((sum, card) => sum + card.total, 0);
  const completedLessons = courseCards.reduce((sum, card) => sum + card.completed, 0);

  const totalPoints = attempts.reduce(
    (sum, attempt) =>
      sum + (attempt.total_questions ? Math.round((attempt.score / attempt.total_questions) * 100) : 0),
    0,
  );
  const averageScore = attempts.length
    ? Math.round(
        attempts.reduce(
          (sum, attempt) =>
            sum + (attempt.total_questions ? (attempt.score / attempt.total_questions) * 100 : 0),
          0,
        ) / attempts.length,
      )
    : 0;

  const startedCourses = courseCards.filter(
    (card) => card.lastTouched > 0 || card.completed > 0,
  );
  const continueCard =
    (startedCourses.length ? startedCourses : courseCards).sort(
      (a, b) => b.lastTouched - a.lastTouched,
    )[0] ?? null;
  const continueLesson = continueCard?.nextLesson ?? continueCard?.lessons[0] ?? null;

  const quizLookup = useMemo(() => {
    const map = new Map<string, { title: string; courseId: string; lessonId: string }>();
    details.forEach((detail) => {
      detail.modules.forEach((module) => {
        module.lessons.forEach((lesson) => {
          if (lesson.quiz_id) {
            map.set(lesson.quiz_id, {
              title: lesson.title,
              courseId: detail.id,
              lessonId: lesson.id,
            });
          }
        });
      });
    });
    return map;
  }, [details]);

  const recommended = courses
    .filter(
      (course) =>
        course.grade_level === user?.grade_level &&
        !myCourses.some((mine) => mine.id === course.id),
    )
    .slice(0, 3);

  const today = new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(new Date());

  if (!user) return null;

  return (
    <div>
      <section className="mesh-bg border-b border-border">
        <div className="container-page py-9 sm:py-12">
          <div className="flex flex-wrap items-end justify-between gap-5">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs text-muted-foreground">
                <CalendarDays className="size-3.5" />
                {today}
              </p>
              <h1 className="mt-2 text-balance text-2xl font-extrabold tracking-tight sm:text-3xl">
                أهلاً {user.full_name.split(" ")[0]} — يلا نكمل؟
              </h1>
              <p className="mt-2 text-sm text-muted-foreground">
                {statsPending
                  ? "بنجهّز بياناتك… ثانية واحدة."
                  : completedLessons > 0
                    ? `خلصت ${formatNumber(completedLessons)} درس، ولسه في ${formatNumber(
                        Math.max(0, totalLessons - completedLessons),
                      )} في انتظارك.`
                    : "أول خطوة هي أصعب خطوة — ابدأ أول درس النهاردة."}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="bg-card/70 py-1.5">
                <GraduationCap className="size-3.5 text-primary-text" />
                {GRADE_LABELS[user.grade_level]}
              </Badge>
              {user.role === "admin" ? (
                <Button variant="outline" size="sm" asChild>
                  <Link to="/admin">لوحة التحكم</Link>
                </Button>
              ) : null}
              <Button
                size="sm"
                variant="outline"
                onClick={() => setPasswordOpen(true)}
              >
                <KeyRound />
                كلمة المرور
              </Button>
              <Button size="sm" asChild>
                <Link to="/courses">
                  <BookOpen />
                  تصفح الكورسات
                </Link>
              </Button>
            </div>
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              {
                label: "كورساتي",
                value: statsPending ? "—" : formatNumber(courseCards.length),
                icon: BookOpen,
              },
              {
                label: "دروس مكتملة",
                value: statsPending
                  ? "—"
                  : `${formatNumber(completedLessons)}/${formatNumber(totalLessons || 0)}`,
                icon: Check,
              },
              {
                label: "متوسط الكويزات",
                value: statsPending ? "—" : `${formatNumber(averageScore)}%`,
                icon: Target,
              },
              {
                label: "نقاطك",
                value: statsPending ? "—" : formatNumber(totalPoints),
                icon: Zap,
              },
            ].map((stat) => (
              <div
                key={stat.label}
                className="flex items-center gap-3 rounded-xl border border-border bg-card/70 p-3.5 shadow-sm backdrop-blur sm:p-4"
              >
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-primary-soft text-primary-text">
                  <stat.icon className="size-4" />
                </span>
                <div className="min-w-0">
                  <p className="truncate font-en text-base font-extrabold leading-none sm:text-lg">
                    {stat.value}
                  </p>
                  <p className="mt-1 truncate text-[10px] text-muted-foreground sm:text-[11px]">
                    {stat.label}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {expiringSoon.length > 0 || lapsed.length > 0 ? (
      <div className="container-page space-y-3 pt-5">
        {expiringSoon.map(({ course, days }) => (
          <div
            key={`expiring-${course.id}`}
            className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold/30 bg-gold-soft/60 px-4 py-3 text-xs"
          >
            <span className="flex items-center gap-2">
              <Clock className="size-4 text-gold-text" />
              اشتراكك في <strong>{course.title}</strong>{" "}
              {days === 0 ? "بينتهي النهاردة" : `بينتهي خلال ${formatNumber(days)} يوم`}.
            </span>
            <a
              href={whatsappUrl(
                SUPPORT_WHATSAPP,
                `السلام عليكم، عايز أجدد اشتراك كورس: ${course.title}`,
              )}
              target="_blank"
              rel="noreferrer"
              className="font-bold text-gold-text underline decoration-dotted"
            >
              جدّد من واتساب
            </a>
          </div>
        ))}

        {lapsed.length > 0 ? (
          <div className="rounded-xl border border-border bg-card px-4 py-3">
            <p className="text-xs font-bold">اشتراكات منتهية أو ملغاة</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {lapsed.slice(0, 4).map((row) => (
                <a
                  key={`lapsed-${row.id}`}
                  href={whatsappUrl(
                    SUPPORT_WHATSAPP,
                    `السلام عليكم، عايز أجدّد الوصول لكورس: ${row.course.title}`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted/50 px-2.5 py-1.5 text-[11px] text-muted-foreground transition hover:border-primary/40 hover:text-foreground"
                >
                  <KeyRound className="size-3" />
                  {row.course.title}
                  <span className="text-gold-text">جدّد</span>
                </a>
              ))}
            </div>
          </div>
        ) : null}
      </div>
      ) : null}

      <section className="container-page py-8">
        {enrollmentsLoading || detailsLoading ? (
          <Skeleton className="h-52 w-full rounded-2xl" />
        ) : enrollmentsFailed ? (
          <EmptyState
            icon={GraduationCap}
            title="تعذّر تحميل كورساتك"
            description="حصلت مشكلة في الاتصال. جرّب تاني."
            action={<Button onClick={() => void refetchEnrollments()}>إعادة المحاولة</Button>}
          />
        ) : courseCards.length === 0 ? (
          <EmptyState
            icon={GraduationCap}
            title="لسه مبدأتش رحلتك"
            description="اشترك في أول كورس، أو جرّب كورس التأسيس المجاني وابدأ من أول درس."
            action={
              <Button asChild>
                <Link to="/courses">
                  <BookOpen />
                  تصفح الكورسات
                </Link>
              </Button>
            }
          />
        ) : (
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.45fr_0.55fr]">
            <div className="min-w-0 space-y-6">
              {continueCard && continueLesson ? (
                <Reveal>
                  <Card className="relative overflow-hidden">
                    <div className="absolute inset-x-0 top-0 h-1 bg-gradient-to-l from-[#BE123C] via-[#E11D48] to-[#F59E0B]" />
                    <div className="grid gap-6 p-6 sm:grid-cols-[1fr_auto] sm:items-center">
                      <div>
                        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary-soft px-3 py-1 text-[10px] font-semibold text-primary-text">
                          <Play className="size-3 fill-current" />
                          كمّل من حيث وقفت
                        </span>
                        <h2 className="mt-3 text-lg font-bold leading-snug sm:text-xl">
                          {continueLesson.title}
                        </h2>
                        <p className="mt-1.5 text-xs text-muted-foreground">
                          {continueCard.course.title}
                        </p>
                        <div className="mt-4 flex items-center gap-3">
                          <Progress
                            value={percent(continueCard.completed, continueCard.total)}
                            className="w-40"
                          />
                          <span className="font-en text-[11px] font-semibold text-muted-foreground">
                            {continueCard.completed}/{continueCard.total}
                          </span>
                        </div>
                        <div className="mt-5 flex flex-wrap gap-2">
                          <Button asChild>
                            <Link
                              to={`/learn/${continueCard.course.id}?lesson=${continueLesson.id}`}
                            >
                              <Play />
                              كمّل الدرس
                            </Link>
                          </Button>
                          <Button variant="ghost" asChild>
                            <Link to={`/courses/${continueCard.course.id}`}>تفاصيل الكورس</Link>
                          </Button>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 sm:flex-col sm:items-center">
                        <ProgressRing
                          value={percent(continueCard.completed, continueCard.total)}
                          size={96}
                        />
                        <p className="text-center text-[10px] leading-relaxed text-muted-foreground">
                          إنجازك في
                          <br />
                          <span className="font-semibold text-foreground">
                            {GRADE_SHORT[continueCard.course.grade_level]}
                          </span>
                        </p>
                      </div>
                    </div>
                  </Card>
                </Reveal>
              ) : null}

              <div>
                <div className="mb-4 flex items-center justify-between">
                  <h2 className="text-lg font-bold">كورساتي</h2>
                  <span className="text-xs text-muted-foreground">
                    {formatNumber(courseCards.length)} كورس
                  </span>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  {courseCards.map((card, index) => (
                    <Reveal key={card.course.id} delay={index * 0.04}>
                      <Card className="flex h-full flex-col p-4">
                        <div className="flex items-start gap-3">
                          <span
                            className={cn(
                              "grid size-10 shrink-0 place-items-center rounded-xl bg-gradient-to-br text-white",
                              COURSE_GRADIENTS[card.course.course_type],
                            )}
                          >
                            <BookOpen className="size-4.5" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="line-clamp-2 break-words text-sm font-bold">{card.course.title}</h3>
                            <p className="mt-0.5 text-[10px] text-muted-foreground">
                              {COURSE_TYPE_LABELS[card.course.course_type]} •{" "}
                              {GRADE_SHORT[card.course.grade_level]}
                            </p>
                          </div>
                        </div>
                        <div className="mt-4 flex items-center justify-between text-[10px] text-muted-foreground">
                          <span>
                            {card.completed} من {card.total} درس
                          </span>
                          <span className="font-en font-semibold">{card.pct}%</span>
                        </div>
                        <Progress value={card.pct} className="mt-1.5 h-1.5" />
                        <div className="mt-3 flex items-center justify-between">
                          {card.pct === 100 ? (
                            <Badge variant="success">
                              <Check className="size-3" />
                              مكتمل
                            </Badge>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[10px] text-muted-foreground">
                              <Clock className="size-3" />
                              {card.nextLesson ? "في انتظارك" : "جاهز للمراجعة"}
                            </span>
                          )}
                          <Button variant="ghost" size="sm" asChild className="h-8 px-2 text-xs">
                            <Link
                              to={`/learn/${card.course.id}${
                                (card.nextLesson ?? card.lessons[0])
                                  ? `?lesson=${(card.nextLesson ?? card.lessons[0]).id}`
                                  : ""
                              }`}
                            >
                              {card.pct === 100 ? "راجع" : "كمّل"}
                              <ArrowLeft />
                            </Link>
                          </Button>
                        </div>
                      </Card>
                    </Reveal>
                  ))}
                </div>
              </div>

              <Card className="p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <h2 className="text-base font-bold">آخر الكويزات</h2>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      نتيجتك في كل محاولة، وسبب الإجابة الصح
                    </p>
                  </div>
                  <span className="grid size-9 place-items-center rounded-lg bg-gold-soft text-gold-text">
                    <ListChecks className="size-4.5" />
                  </span>
                </div>

                {attempts.length === 0 ? (
                  <div className="mt-4 rounded-xl border border-dashed border-border p-6 text-center">
                    <p className="text-xs text-muted-foreground">
                      لسه ماحلّتش أي كويز. افتح أي درس فيه كويز وابدأ.
                    </p>
                    <Button variant="outline" size="sm" className="mt-3" asChild>
                      <Link to="/courses">تصفح الكورسات</Link>
                    </Button>
                  </div>
                ) : (
                  <div className="mt-4 divide-y divide-border">
                    {attempts.slice(0, 4).map((attempt) => {
                      const quiz = quizLookup.get(attempt.quiz_id);
                      const pct = percent(attempt.score, attempt.total_questions);
                      const tone = scoreTone(attempt.score, attempt.total_questions);
                      return (
                        <div
                          key={attempt.id}
                          className="flex items-center gap-3 py-3 first:pt-1 last:pb-1"
                        >
                          <span
                            className="grid size-9 shrink-0 place-items-center rounded-full text-[11px] font-bold"
                            style={{
                              color: tone.color,
                              backgroundColor: `color-mix(in srgb, ${tone.color} 12%, transparent)`,
                            }}
                          >
                            {pct}%
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-semibold">
                              {quiz?.title ?? "كويز"}
                            </p>
                            <p className="mt-0.5 text-[10px] text-muted-foreground">
                              {formatDate(attempt.completed_at)} • {tone.label}
                            </p>
                          </div>
                          <span className="font-en text-[11px] font-bold text-muted-foreground">
                            {attempt.score}/{attempt.total_questions}
                          </span>
                          {quiz ? (
                            <Button variant="ghost" size="icon-sm" asChild>
                              <Link
                                to={`/learn/${quiz.courseId}?lesson=${quiz.lessonId}`}
                                aria-label="راجع الكويز"
                              >
                                <ArrowLeft className="size-3.5" />
                              </Link>
                            </Button>
                          ) : null}
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </div>

            <aside className="space-y-4">
              {recommended.length ? (
                <Card className="p-5">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-bold">مقترح لك</h3>
                    <Sparkles className="size-4 text-primary-text" />
                  </div>
                  <div className="mt-3 space-y-2">
                    {recommended.map((course) => (
                      <Link
                        key={course.id}
                        to={`/courses/${course.id}`}
                        className="group flex items-center gap-2.5 rounded-xl border border-border p-2.5 transition hover:border-primary/30 hover:bg-muted/50"
                      >
                        <span
                          className={cn(
                            "grid size-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br text-white",
                            COURSE_GRADIENTS[course.course_type],
                          )}
                        >
                          <BookOpen className="size-3.5" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-semibold group-hover:text-primary-text">
                            {course.title}
                          </p>
                          <p className="text-[10px] text-muted-foreground">
                            {course.is_free
                              ? "مجاني"
                              : `${formatNumber(course.price_display ?? 0)} ج.م`}
                          </p>
                        </div>
                        <ArrowLeft className="size-3.5 text-muted-foreground" />
                      </Link>
                    ))}
                  </div>
                </Card>
              ) : null}

              <a
                href={whatsappUrl(
                  SUPPORT_WHATSAPP,
                  "السلام عليكم، عندي سؤال بخصوص كورساتي على المنصة.",
                )}
                target="_blank"
                rel="noreferrer"
                className="flex items-center gap-3 rounded-2xl border border-success/20 bg-success-soft/60 p-4 transition hover:brightness-105"
              >
                <span className="grid size-9 place-items-center rounded-lg bg-success/15 text-success-text">
                  <Sparkles className="size-4" />
                </span>
                <div>
                  <p className="text-xs font-semibold">محتاج مساعدة؟</p>
                  <p className="text-[10px] text-muted-foreground">كلّم الدعم على واتساب</p>
                </div>
              </a>
            </aside>
          </div>
        )}
      </section>
      <Dialog open={passwordOpen} onOpenChange={setPasswordOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>تغيير كلمة المرور</DialogTitle>
            <DialogDescription>
              اختار كلمة مرور جديدة من 8 أحرف على الأقل، هتفضل شغالة على كل أجهزتك.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="new-password">كلمة المرور الجديدة</Label>
              <Input
                id="new-password"
                type="password"
                dir="ltr"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-password">تأكيد كلمة المرور</Label>
              <Input
                id="confirm-password"
                type="password"
                dir="ltr"
                value={confirmPassword}
                onChange={(event) => setConfirmPassword(event.target.value)}
                autoComplete="new-password"
              />
            </div>
            <Button
              className="w-full"
              disabled={savingPassword}
              onClick={() => void savePassword()}
            >
              {savingPassword ? <Loader2 className="animate-spin" /> : <KeyRound />}
              حفظ كلمة المرور
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
