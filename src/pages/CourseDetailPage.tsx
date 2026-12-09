import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  Clock,
  FileText,
  GraduationCap,
  KeyRound,
  Layers,
  ListChecks,
  Lock,
  MessageCircle,
  PenLine,
  Play,
  ShieldCheck,
  Sparkles,
  Video,
} from "lucide-react";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/common/EmptyState";
import { Reveal } from "@/components/common/SectionHeading";
import { CourseCard, CourseCover } from "@/components/courses/CourseCard";
import { RedeemCodeModal } from "@/components/modals/RedeemCodeModal";
import { useAuth } from "@/hooks/useAuth";
import { useCourseDetail, useCourseStats, useCourses, useMyEnrollments } from "@/hooks/useCourses";
import { SUPPORT_WHATSAPP } from "@/lib/supabase";
import type { OutlineLesson } from "@/types/database";
import {
  COURSE_TYPE_LABELS,
  COURSE_TYPE_STYLES,
  GRADE_LABELS,
  LESSON_TYPE_LABELS,
  cn,
  formatDuration,
  formatNumber,
  whatsappUrl,
} from "@/lib/utils";
import { trackEvent } from "@/lib/analytics";

const lessonIcons = {
  explanation: Video,
  homework_solution: PenLine,
  pdf: FileText,
  quiz: ListChecks,
};

export function CourseDetailPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const { user } = useAuth();
  const {
    data: detail,
    isLoading,
    isError: detailFailed,
    refetch: refetchDetail,
  } = useCourseDetail(courseId, user?.id ?? null);
  const { data: allCourses = [] } = useCourses();
  const { data: allStats = [] } = useCourseStats();
  const { data: enrollments = [] } = useMyEnrollments(user?.id);
  const [redeemOpen, setRedeemOpen] = useState(false);

  const statsMap = useMemo(
    () => new Map(allStats.map((stat) => [stat.course_id, stat])),
    [allStats],
  );
  const enrolledIds = useMemo(
    () => new Set(enrollments.map((row) => row.course_id)),
    [enrollments],
  );

  useEffect(() => {
    if (!detail) return;
    trackEvent("course_viewed", {
      course_id: detail.id,
      grade_level: detail.grade_level,
    });
  }, [detail?.id, detail?.grade_level]);

  if (isLoading) {
    return (
      <div className="container-page py-12">
        <Skeleton className="h-7 w-56" />
        <div className="mt-6 grid grid-cols-1 gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="space-y-4">
            <Skeleton className="h-12 w-3/4" />
            <Skeleton className="h-24 w-full" />
            <Skeleton className="h-64 w-full" />
          </div>
          <Skeleton className="h-96 w-full" />
        </div>
      </div>
    );
  }

  if (detailFailed) {
    return (
      <div className="container-page py-16">
        <EmptyState
          icon={BookOpen}
          title="تعذّر تحميل الكورس"
          description="حصلت مشكلة في الاتصال. جرّب تاني بعد لحظات."
          action={<Button onClick={() => void refetchDetail()}>إعادة المحاولة</Button>}
        />
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="container-page py-16">
        <EmptyState
          icon={BookOpen}
          title="الكورس غير موجود"
          description="يمكن الكورس اتشال أو الرابط غير صحيح. تصفح باقي الكورسات من المكتبة."
          action={
            <Button asChild>
              <Link to="/courses">
                <ArrowLeft />
                رجوع للكورسات
              </Link>
            </Button>
          }
        />
      </div>
    );
  }

  const lessons = detail.modules.flatMap((module) => module.lessons);
  const quizCount = lessons.filter((lesson) => lesson.has_quiz).length;
  const pdfCount = lessons.filter((lesson) => lesson.lesson_type === "pdf").length;
  const previewCount = lessons.filter((lesson) => lesson.is_free_preview).length;
  const unlocked =
    !detail.blocked &&
    (detail.is_free || detail.enrolled || detail.is_admin || detail.has_access);
  const previewLesson = lessons.find((lesson) => lesson.is_free_preview) ?? null;
  const blocked = Boolean(detail.blocked);
  const blockedHref = whatsappUrl(
    SUPPORT_WHATSAPP,
    `السلام عليكم، حسابي ممنوع من كورس: ${detail.title}`,
  );
  const related = allCourses
    .filter((course) => course.grade_level === detail.grade_level && course.id !== detail.id)
    .slice(0, 3);

  const supportHref = whatsappUrl(
    SUPPORT_WHATSAPP,
    `السلام عليكم، محتاج كود اشتراك في كورس: ${detail.title}`,
  );

  return (
    <div>
      <section className="relative overflow-hidden mesh-bg">
        <div className="absolute inset-0 grid-pattern" />
        <div className="container-page relative py-8 sm:py-12">
          <nav className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <Link to="/" className="hover:text-foreground">
              الرئيسية
            </Link>
            <ChevronLeft className="size-3" />
            <Link to="/courses" className="hover:text-foreground">
              الكورسات
            </Link>
            <ChevronLeft className="size-3" />
            <span className="max-w-56 truncate text-foreground">{detail.title}</span>
          </nav>

          <div className="mt-6 grid items-start gap-10 lg:grid-cols-[1.25fr_0.75fr]">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="outline" className="bg-card/70">
                  <GraduationCap className="size-3.5" />
                  {GRADE_LABELS[detail.grade_level]}
                </Badge>
                <Badge
                  variant="outline"
                  className={cn("bg-card/70", COURSE_TYPE_STYLES[detail.course_type])}
                >
                  {COURSE_TYPE_LABELS[detail.course_type]}
                </Badge>
                {detail.is_free ? (
                  <Badge variant="success">
                    <Sparkles className="size-3" />
                    مجاني بالكامل
                  </Badge>
                ) : null}
                {detail.enrolled ? (
                  <Badge variant="success">
                    <Check className="size-3" />
                    أنت مشترك
                  </Badge>
                ) : null}
                {detail.is_admin ? (
                  <Badge variant="secondary">
                    <ShieldCheck className="size-3" />
                    عرض إدارة
                  </Badge>
                ) : null}
              </div>

              <h1 className="mt-4 text-balance text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl">
                {detail.title}
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-muted-foreground sm:text-base">
                {detail.description}
              </p>

              {blocked ? (
                <div className="mt-4 rounded-xl border border-danger/30 bg-danger/5 p-3 text-xs leading-relaxed text-danger">
                  حسابك موقوف من الكورس ده من إدارة المنصة. لو ده حصل بالغلط،{" "}
                  <a
                    href={blockedHref}
                    target="_blank"
                    rel="noreferrer"
                    className="font-bold underline decoration-dotted"
                  >
                    كلّم الدعم على واتساب
                  </a>
                  .
                </div>
              ) : null}

              <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2.5 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <Layers className="size-4 text-primary-text" />
                  {formatNumber(detail.stats.total_lessons)} درس
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="size-4 text-primary-text" />
                  {formatDuration(detail.stats.total_minutes)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <ListChecks className="size-4 text-primary-text" />
                  {formatNumber(quizCount)} كويز
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="size-4 text-primary-text" />
                  {formatNumber(pdfCount)} ملخص PDF
                </span>
                {previewCount > 0 ? (
                  <span className="inline-flex items-center gap-1.5 text-success-text">
                    <Play className="size-4" />
                    {formatNumber(previewCount)} درس معاينة
                  </span>
                ) : null}
              </div>

              <div className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center">
                {unlocked ? (
                  <Button size="lg" variant="navy" asChild>
                    <Link
                      to={`/learn/${detail.id}${previewLesson ? `?lesson=${previewLesson.id}` : ""}`}
                    >
                      <Play />
                      {detail.enrolled ? "كمّل التعلّم" : "ابدأ التعلّم"}
                      <ArrowLeft />
                    </Link>
                  </Button>
                ) : blocked ? (
                  <Button size="lg" variant="outline" asChild>
                    <a href={blockedHref} target="_blank" rel="noreferrer">
                      <MessageCircle className="text-success-text" />
                      تم منعك من الكورس — كلّم الدعم
                    </a>
                  </Button>
                ) : (
                  <Button size="lg" variant="gold" onClick={() => setRedeemOpen(true)}>
                    <KeyRound />
                    فعّل كودك
                  </Button>
                )}
                {!unlocked && !blocked && previewLesson ? (
                  <Button size="lg" variant="outline" asChild>
                    <Link
                      to={`/learn/${detail.id}?lesson=${previewLesson.id}`}
                      className="text-foreground"
                    >
                      <Play />
                      شاهد درس معاينة
                    </Link>
                  </Button>
                ) : (
                  <Button size="lg" variant="outline" asChild>
                    <a href={supportHref} target="_blank" rel="noreferrer">
                      <MessageCircle className="text-success-text" />
                      اطلب كود
                    </a>
                  </Button>
                )}
              </div>

              <div className="mt-6 flex items-center gap-3">
                <span className="size-10 shrink-0 overflow-hidden rounded-xl border border-white/15 bg-[#0F172A]">
                  <img
                    src="/images/teacher/cutout/course.webp"
                    alt="المستر"
                    className="size-full object-contain"
                  />
                </span>
                <div className="text-xs">
                  <p className="font-bold">المستر</p>
                  <p className="text-muted-foreground">مدرّس اللغة الإنجليزية — الثانوية</p>
                </div>
              </div>
            </div>

            <div className="hidden lg:block">
              <CourseCover
                course={detail}
                size="hero"
                className="rounded-3xl shadow-lift ring-1 ring-border"
              />
            </div>
          </div>
        </div>
      </section>

      <section className="container-page py-10">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-[1.15fr_0.85fr]">
          <div className="min-w-0 space-y-8">
            <Reveal>
              <Card className="p-6">
                <h2 className="text-lg font-bold">هتتعلم إيه في الكورس؟</h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  {[
                    `شرح كامل لمحتوى ${COURSE_TYPE_LABELS[detail.course_type]} خطوة بخطوة`,
                    "كلمات وقواعد في سياق حقيقي، مش حفظ قوائم",
                    "تدريبات وأسئلة على نمط امتحان الثانوية",
                    "ملخصات PDF مركزة قبل الامتحان",
                    "كويزات بتصحيح فوري وشرح لكل إجابة",
                    "متابعة تقدمك ومعرفة أول درس ناقص",
                  ].map((item) => (
                    <div key={item} className="flex items-start gap-2.5 text-sm">
                      <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded-full bg-success-soft text-success-text">
                        <Check className="size-3" />
                      </span>
                      <span className="leading-relaxed text-muted-foreground">{item}</span>
                    </div>
                  ))}
                </div>
              </Card>
            </Reveal>

            <div>
              <div className="mb-4 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold">محتوى الكورس</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {detail.modules.length} وحدات • {formatNumber(lessons.length)} درس
                  </p>
                </div>
                {!unlocked ? (
                  <Badge variant="secondary" className="gap-1.5">
                    <Lock className="size-3" />
                    دروس مقفولة لحد التفعيل
                  </Badge>
                ) : null}
              </div>

              <Accordion
                type="single"
                collapsible
                defaultValue={detail.modules[0]?.id}
                className="overflow-hidden rounded-2xl border border-border bg-card"
              >
                {detail.modules.map((module, moduleIndex) => {
                  const minutes = module.lessons.reduce(
                    (sum, lesson) => sum + lesson.duration_minutes,
                    0,
                  );
                  return (
                    <AccordionItem
                      key={module.id}
                      value={module.id}
                      className="border-b border-border px-4 last:border-b-0 sm:px-5"
                    >
                      <AccordionTrigger className="py-4">
                        <span className="flex items-start gap-3">
                          <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary-soft font-en text-xs font-bold text-primary-text">
                            {String(moduleIndex + 1).padStart(2, "0")}
                          </span>
                          <span className="text-start">
                            <span className="block text-sm font-semibold">{module.title}</span>
                            <span className="mt-0.5 block text-[11px] font-normal text-muted-foreground">
                              {module.lessons.length} دروس • {formatDuration(minutes)}
                            </span>
                          </span>
                        </span>
                      </AccordionTrigger>
                      <AccordionContent className="pb-3">
                        <div className="space-y-1">
                          {module.lessons.map((lesson) => (
                            <LessonRow
                              key={lesson.id}
                              lesson={lesson}
                              courseId={detail.id}
                              accessible={unlocked || lesson.is_free_preview || lesson.can_open}
                            />
                          ))}
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  );
                })}
              </Accordion>
            </div>

            <div>
              <div className="mb-4 flex items-center justify-between">
                <h2 className="text-lg font-bold">كورسات تانية لنفس الصف</h2>
                <Link to={`/courses?grade=${detail.grade_level}`} className="text-xs font-semibold text-primary-text">
                  عرض الكل
                </Link>
              </div>
              {related.length ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {related.map((course) => (
                    <CourseCard
                      key={course.id}
                      course={course}
                      stat={statsMap.get(course.id)}
                      enrolled={enrolledIds.has(course.id)}
                    />
                  ))}
                </div>
              ) : (
                <p className="rounded-xl border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                  مفيش كورسات تانية لنفس الصف حاليًا.
                </p>
              )}
            </div>
          </div>

          <aside className="space-y-4 lg:sticky lg:top-24 lg:h-fit">
            <Card className="overflow-hidden p-0">
              <div className="relative">
                <CourseCover course={detail} size="card" />
                {detail.is_free ? (
                  <span className="absolute bottom-3 start-3 rounded-full bg-white px-3 py-1 text-xs font-bold text-emerald-700 shadow">
                    مجاني
                  </span>
                ) : null}
              </div>
              <div className="p-5">
                <div className="flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] text-muted-foreground">طريقة الوصول</p>
                    <p
                      className={cn(
                        "mt-1 text-lg font-extrabold",
                        unlocked ? "text-success-text" : "text-foreground",
                      )}
                    >
                      {unlocked ? "مفتوح على حسابك" : "بكود من المستر"}
                    </p>
                  </div>
                  {detail.enrolled ? (
                    <Badge variant="success">مشترك</Badge>
                  ) : (
                    <Badge variant="secondary" className="gap-1">
                      <KeyRound className="size-3" />
                      كود تفعيل
                    </Badge>
                  )}
                </div>

                {unlocked ? (
                  <Button className="mt-4 w-full" size="lg" variant="navy" asChild>
                    <Link
                      to={`/learn/${detail.id}${previewLesson ? `?lesson=${previewLesson.id}` : ""}`}
                    >
                      <Play />
                      {detail.enrolled ? "كمّل التعلّم" : "ابدأ التعلّم"}
                    </Link>
                  </Button>
                ) : blocked ? (
                  <Button className="mt-4 w-full" size="lg" variant="outline" asChild>
                    <a href={blockedHref} target="_blank" rel="noreferrer">
                      <MessageCircle className="text-success-text" />
                      تم منعك من الكورس — كلّم الدعم
                    </a>
                  </Button>
                ) : (
                  <Button
                    className="mt-4 w-full"
                    size="lg"
                    variant="gold"
                    onClick={() => setRedeemOpen(true)}
                  >
                    <KeyRound />
                    فعّل كودك
                  </Button>
                )}

                <p className="mt-2.5 text-center text-[10px] leading-relaxed text-muted-foreground">
                  {unlocked
                    ? "الكورس مفتوح على حسابك — استمتع بكل الدروس."
                    : "الوصول مخصص لطلاب المستر ويتم بكود تفعيل من الدعم."}
                </p>

                <div className="mt-4 flex items-center gap-3 rounded-xl border border-border bg-muted/40 p-3">
                  <img
                    src="/images/teacher/cutout/course.webp"
                    alt="المستر"
                    loading="lazy"
                    className="size-12 rounded-full border border-border object-contain"
                  />
                  <div className="min-w-0">
                    <p className="text-xs font-bold">المستر</p>
                    <p className="text-[10px] leading-relaxed text-muted-foreground">
                      مدرّس اللغة الإنجليزية — الثانوية
                    </p>
                  </div>
                </div>

                <div className="my-4 h-px bg-border" />

                <p className="text-xs font-semibold">الكورس شامل:</p>
                <ul className="mt-3 space-y-2.5 text-xs text-muted-foreground">
                  {[
                    { icon: Video, text: `${formatNumber(lessons.length)} درس مصوّر ومقسّم` },
                    { icon: FileText, text: `${formatNumber(pdfCount)} ملخص PDF للتحميل` },
                    { icon: ListChecks, text: `${formatNumber(quizCount)} كويز بتصحيح فوري` },
                    { icon: Clock, text: "وصول طول مدة الكورس" },
                    { icon: MessageCircle, text: "دعم على واتساب" },
                  ].map((item) => (
                    <li key={item.text} className="flex items-center gap-2.5">
                      <span className="grid size-6 place-items-center rounded-md bg-muted text-primary-text">
                        <item.icon className="size-3.5" />
                      </span>
                      {item.text}
                    </li>
                  ))}
                </ul>

                <div className="mt-5 rounded-xl border border-success/20 bg-success-soft/60 p-3">
                  <p className="text-[11px] font-semibold text-success-text">محتاج كود الاشتراك؟</p>
                  <a
                    href={supportHref}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-foreground hover:underline"
                  >
                    <MessageCircle className="size-3.5 text-success-text" />
                    تواصل معنا على واتساب
                  </a>
                </div>
              </div>
            </Card>

            <Card className="overflow-hidden p-0">
              <div className="flex items-start gap-3 p-5">
                <span className="size-12 shrink-0 overflow-hidden rounded-xl border border-border bg-[#0F172A]">
                  <img
                    src="/images/teacher/cutout/years.webp"
                    alt="المستر"
                    className="size-full object-contain"
                  />
                </span>
                <div>
                  <p className="text-sm font-bold">المستر</p>
                  <p className="mt-0.5 text-[11px] leading-relaxed text-muted-foreground">
                    +12 سنة في تدريس الإنجليزي للثانوية، وبناء منهج شرح يفهمه الطالب من
                    أول مرة.
                  </p>
                  <div className="mt-2 flex items-center gap-1 text-[10px] text-gold-text">
                    <Sparkles className="size-3" />
                    شرح مركز — أمثلة من الامتحان
                  </div>
                </div>
              </div>
            </Card>
          </aside>
        </div>
      </section>

      <RedeemCodeModal
        open={redeemOpen}
        onOpenChange={setRedeemOpen}
        course={detail}
      />
    </div>
  );
}

function LessonRow({
  lesson,
  courseId,
  accessible,
}: {
  lesson: OutlineLesson;
  courseId: string;
  accessible: boolean;
}) {
  const Icon = lessonIcons[lesson.lesson_type] ?? Play;
  const content = (
    <div
      className={cn(
        "group flex items-center gap-3 rounded-xl px-2.5 py-2.5 transition",
        accessible ? "hover:bg-muted/70" : "opacity-75",
      )}
    >
      <span
        className={cn(
          "grid size-8 shrink-0 place-items-center rounded-lg",
          lesson.is_free_preview || accessible
            ? "bg-success-soft text-success-text"
            : "bg-muted text-muted-foreground",
        )}
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-medium">{lesson.title}</p>
        <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-muted-foreground">
          <span>{LESSON_TYPE_LABELS[lesson.lesson_type]}</span>
          <span>•</span>
          <span>{lesson.duration_minutes} دقيقة</span>
          {lesson.is_free_preview ? (
            <>
              <span>•</span>
              <span className="font-semibold text-success-text">معاينة مجانية</span>
            </>
          ) : null}
        </div>
      </div>
      {accessible ? (
        <span className="grid size-7 place-items-center rounded-full bg-primary-soft text-primary-text transition group-hover:bg-primary group-hover:text-white">
          <Play className="size-3 fill-current" />
        </span>
      ) : (
        <Lock className="size-4 text-muted-foreground" />
      )}
    </div>
  );

  if (!accessible) return content;
  return (
    <Link to={`/learn/${courseId}?lesson=${lesson.id}`} className="block">
      {content}
    </Link>
  );
}
