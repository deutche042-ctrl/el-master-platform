import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate, useParams, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import confetti from "canvas-confetti";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Check,
  CheckCircle2,
  ExternalLink,
  FileText,
  KeyRound,
  List,
  ListChecks,
  Lock,
  MessageCircle,
  Play,
  Video,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/common/EmptyState";
import { ProgressRing } from "@/components/common/ProgressRing";
import { LessonTabs } from "@/components/player/LessonTabs";
import { VideoPlayer } from "@/components/player/VideoPlayer";
import { QuizEngine } from "@/components/quiz/QuizEngine";
import { RedeemCodeModal } from "@/components/modals/RedeemCodeModal";
import { useAuth } from "@/hooks/useAuth";
import {
  queryKeys,
  useCourseDetail,
  useLessonBundle,
  useMyProgress,
  useSaveProgress,
} from "@/hooks/useCourses";
import { data } from "@/lib/data";
import { SUPPORT_WHATSAPP } from "@/lib/supabase";
import type { OutlineLesson } from "@/types/database";
import {
  LESSON_TYPE_LABELS,
  cn,
  formatDuration,
  percent,
  whatsappUrl,
} from "@/lib/utils";
import { trackEvent } from "@/lib/analytics";

const lessonTypeIcons = {
  explanation: Video,
  homework_solution: BookOpen,
  pdf: FileText,
  quiz: ListChecks,
};

export function LearnPage() {
  const { courseId } = useParams<{ courseId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user } = useAuth();
  const courseQuery = useCourseDetail(courseId, user?.id ?? null);
  const progressQuery = useMyProgress(user?.id);
  const saveProgress = useSaveProgress();
  const detail = courseQuery.data;
  const [quizOpen, setQuizOpen] = useState(false);
  const [mobileContent, setMobileContent] = useState(false);
  const [redeemOpen, setRedeemOpen] = useState(false);
  const savingPosition = useRef(false);

  const progressMap = useMemo(
    () => new Map((progressQuery.data ?? []).map((row) => [row.lesson_id, row])),
    [progressQuery.data],
  );

  const outlineLessons = useMemo(
    () => detail?.modules.flatMap((module) => module.lessons) ?? [],
    [detail],
  );

  const unlocked = detail
    ? detail.is_free || detail.enrolled || detail.is_admin || detail.has_access
    : false;

  const requestedId = searchParams.get("lesson");
  const requestedLesson = requestedId
    ? outlineLessons.find((lesson) => lesson.id === requestedId)
    : undefined;
  const firstIncomplete = outlineLessons.find(
    (lesson) =>
      (unlocked || lesson.is_free_preview || lesson.can_open) &&
        !progressMap.get(lesson.id)?.completed,
  );
  const firstAccessible = outlineLessons.find(
    (lesson) => unlocked || lesson.is_free_preview || lesson.can_open,
  );
  const activeLesson =
    requestedLesson ?? firstIncomplete ?? firstAccessible ?? outlineLessons[0];

  const activeId = activeLesson?.id;
  const activeModule = detail?.modules.find((module) =>
    module.lessons.some((lesson) => lesson.id === activeId),
  );

  const bundleQuery = useLessonBundle(activeId);
  const bundle = bundleQuery.data;
  const lessonProgress =
    (activeId ? progressMap.get(activeId) : undefined) ?? bundle?.progress;

  const completedCount = outlineLessons.filter(
    (lesson) => progressMap.get(lesson.id)?.completed,
  ).length;
  const overallPct = percent(completedCount, outlineLessons.length);

  useEffect(() => {
    setQuizOpen(activeLesson?.lesson_type === "quiz");
    setMobileContent(false);
  }, [activeId, activeLesson?.lesson_type]);

  useEffect(() => {
    if (!activeLesson) return;
    trackEvent("lesson_started", {
      course_id: detail?.id ?? null,
      lesson_id: activeLesson.id,
    });
  }, [activeLesson?.id, detail?.id]);

  const queryClient = useQueryClient();

  const goToLesson = (lessonId: string) => {
    setSearchParams({ lesson: lessonId });
    window.scrollTo({ top: 80, behavior: "smooth" });
  };

  const handleComplete = async () => {
    if (!bundle || saveProgress.isPending) return;
    const alreadyCompleted = Boolean(lessonProgress?.completed);
    try {
      await saveProgress.mutateAsync({
        lesson_id: bundle.lesson.id,
        completed: true,
        last_position_seconds: lessonProgress?.last_position_seconds ?? 0,
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.lesson(bundle.lesson.id) });
      if (!alreadyCompleted) {
        trackEvent("lesson_completed", {
          course_id: detail?.id ?? null,
          lesson_id: bundle.lesson.id,
        });
        if (completedCount + 1 >= outlineLessons.length && outlineLessons.length > 0) {
          confetti({
            particleCount: 160,
            spread: 90,
            origin: { y: 0.6 },
            colors: ["#BE123C", "#F59E0B", "#10B981", "#E11D48"],
          });
          toast.success("مبروك! خلصت كل دروس الكورس", {
            description: "افتخر بتقدمك، وابدأ الكورس اللي بعده.",
          });
        } else {
          toast.success("تم تسجيل الدرس كمكتمل");
        }
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر حفظ التقدم.");
    }
  };

  const handleVideoProgress = useCallback(
    async (position: number) => {
      if (!bundle || savingPosition.current) return;
      savingPosition.current = true;
      try {
        await data.saveProgress({
          lesson_id: bundle.lesson.id,
          completed: Boolean(lessonProgress?.completed),
          last_position_seconds: Math.floor(position),
        });
      } catch {
        /* progress saving is best-effort */
      } finally {
        savingPosition.current = false;
      }
    },
    [bundle, lessonProgress?.completed],
  );

  if (courseQuery.isLoading || progressQuery.isLoading) {
    return (
      <div className="container-page py-8">
        <Skeleton className="h-10 w-64" />
        <div className="mt-4 grid gap-6 lg:grid-cols-[1fr_350px]">
          <div>
            <Skeleton className="aspect-video w-full rounded-2xl" />
            <Skeleton className="mt-4 h-24 w-full" />
          </div>
          <Skeleton className="h-[420px] w-full rounded-2xl" />
        </div>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="container-page py-16">
        <EmptyState
          icon={BookOpen}
          title="الكورس غير موجود"
          description="الرابط غير صحيح أو الكورس اتشال. تصفح الكورسات بدلًا من كده."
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

  const currentIndex = outlineLessons.findIndex((lesson) => lesson.id === activeId);
  const canOpen = (lesson: OutlineLesson) =>
    unlocked || lesson.is_free_preview || lesson.can_open;
  const previousLesson = outlineLessons
    .slice(0, Math.max(0, currentIndex))
    .reverse()
    .find(canOpen);
  const nextLesson = outlineLessons.slice(currentIndex + 1).find(canOpen);
  const activeAccessible = activeLesson
    ? unlocked || activeLesson.is_free_preview || activeLesson.can_open
    : false;
  const lessonCompleted = Boolean(lessonProgress?.completed);

  // Without course access the player never opens by itself. Only an explicit
  // preview link (or a single lesson granted by a code) may open a lesson.
  const hasGrantedLesson = outlineLessons.some(
    (lesson) => lesson.can_open && !lesson.is_free_preview,
  );
  if (detail && !unlocked && !requestedId && !hasGrantedLesson) {
    return <Navigate to={`/courses/${detail.id}`} replace />;
  }

  return (
    <div>
      <div className="sticky top-16 z-30 border-b border-border bg-background/85 backdrop-blur-xl sm:top-[4.5rem]">
        <div className="mx-auto flex h-14 max-w-[1500px] items-center gap-2 px-3 sm:px-5">
          <Button variant="ghost" size="icon-sm" asChild aria-label="رجوع للكورس">
            <Link to={`/courses/${detail.id}`}>
              <ArrowRight className="size-4" />
            </Link>
          </Button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold">{detail.title}</p>
            <div className="mt-1 flex items-center gap-2">
              <Progress value={overallPct} className="h-1 w-24 sm:w-40" />
              <span className="font-en text-[10px] text-muted-foreground">{overallPct}%</span>
            </div>
          </div>
          <Badge variant="secondary" className="hidden font-en sm:inline-flex">
            {completedCount}/{outlineLessons.length}
          </Badge>
          <Button
            variant="outline"
            size="sm"
            className="lg:hidden"
            onClick={() => {
              setMobileContent((value) => {
                const next = !value;
                if (next) {
                  window.setTimeout(
                    () => document.getElementById("course-outline")?.scrollIntoView({ block: "start" }),
                    60,
                  );
                }
                return next;
              });
            }}
          >
            {mobileContent ? <X /> : <List />}
            المحتوى
          </Button>
        </div>
      </div>

      <div className="mx-auto max-w-[1500px] px-3 py-5 sm:px-5">
        <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_350px] lg:items-start">
          <div className="min-w-0">
            {activeLesson ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge variant="secondary">{activeModule?.title}</Badge>
                      <span className="text-[10px] text-muted-foreground">
                        {LESSON_TYPE_LABELS[activeLesson.lesson_type]} •{" "}
                        {formatDuration(activeLesson.duration_minutes)}
                      </span>
                      {activeLesson.is_free_preview && !unlocked ? (
                        <Badge variant="success">معاينة مجانية</Badge>
                      ) : null}
                      {detail.is_admin ? (
                        <Badge variant="gold">دخول أدمن — كل الدروس مفتوحة</Badge>
                      ) : null}
                    </div>
                    <h1 className="mt-2 text-balance text-xl font-bold leading-snug sm:text-2xl">
                      {activeLesson.title}
                    </h1>
                  </div>
                  {bundle ? (
                    <Button
                      variant={lessonCompleted ? "success" : "outline"}
                      size="sm"
                      onClick={() => void handleComplete()}
                      disabled={lessonCompleted || saveProgress.isPending}
                    >
                      {lessonCompleted ? <CheckCircle2 /> : <Check />}
                      {lessonCompleted ? "مكتمل" : "أكملت الدرس"}
                    </Button>
                  ) : null}
                </div>

                <div className="mt-4">
                  {!activeAccessible ? (
                    detail?.blocked ? (
                      <Card className="relative overflow-hidden p-7 text-center sm:p-10">
                        <div className="absolute inset-0 grid-pattern opacity-40" />
                        <div className="relative">
                          <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-danger/10 text-danger">
                            <Lock className="size-7" />
                          </span>
                          <h2 className="mt-4 text-lg font-bold">تم منعك من الكورس ده</h2>
                          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                            حسابك موقوف من الوصول للكورس ده من إدارة المنصة. لو ده حصل بالغلط، كلّم الدعم
                            على واتساب وهما هيراجعوا الحساب.
                          </p>
                          <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
                            <Button asChild>
                              <a
                                href={whatsappUrl(
                                  SUPPORT_WHATSAPP,
                                  `السلام عليكم، حسابي ممنوع من كورس: ${detail.title}`,
                                )}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <MessageCircle />
                                كلّم الدعم
                              </a>
                            </Button>
                            <Button variant="outline" asChild>
                              <Link to="/courses">تصفح كورساتك التانية</Link>
                            </Button>
                          </div>
                        </div>
                      </Card>
                    ) : (
                      <Card className="relative overflow-hidden p-7 text-center sm:p-10">
                        <div className="absolute inset-0 grid-pattern opacity-40" />
                        <div className="relative">
                          <span className="mx-auto grid size-16 place-items-center rounded-2xl bg-primary-soft text-primary-text">
                            <Lock className="size-7" />
                          </span>
                          <h2 className="mt-4 text-lg font-bold">الدرس ده مقفول</h2>
                          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
                            فعّل الكورس بكود الاشتراك عشان تفتح كل الدروس، الملخصات،
                            والكويزات على حسابك.
                          </p>
                          <div className="mt-5 flex flex-col items-center justify-center gap-2 sm:flex-row">
                            <Button onClick={() => setRedeemOpen(true)}>
                              <KeyRound />
                              فعّل كود الاشتراك
                            </Button>
                            <Button variant="outline" asChild>
                              <a
                                href={whatsappUrl(
                                  SUPPORT_WHATSAPP,
                                  `السلام عليكم، محتاج كود اشتراك في كورس: ${detail.title}`,
                                )}
                                target="_blank"
                                rel="noreferrer"
                              >
                                <MessageCircle className="text-success-text" />
                                اطلب كود
                              </a>
                            </Button>
                          </div>
                          <p className="mt-4 text-[10px] text-muted-foreground">
                            أو شاهد دروس المعاينة المجانية من قائمة المحتوى.
                          </p>
                        </div>
                      </Card>
                    )
                  ) : quizOpen && bundle?.quiz ? (
                    <QuizEngine
                      key={bundle.quiz.id}
                      quiz={bundle.quiz}
                      lessonTitle={bundle.lesson.title}
                      onCompleteLesson={() => void handleComplete()}
                      onExit={
                        bundle.lesson.lesson_type === "quiz"
                          ? undefined
                          : () => setQuizOpen(false)
                      }
                    />
                  ) : bundleQuery.isLoading ? (
                    <Skeleton className="aspect-video w-full rounded-2xl" />
                  ) : bundleQuery.isError ? (
                    <Card className="p-8 text-center">
                      <p className="text-sm font-semibold">تعذّر تحميل الدرس</p>
                      <Button
                        variant="outline"
                        className="mt-3"
                        onClick={() => void bundleQuery.refetch()}
                      >
                        حاول تاني
                      </Button>
                    </Card>
                  ) : bundle && bundle.lesson.lesson_type === "pdf" ? (
                    <PdfStage
                      url={bundle.lesson.pdf_url}
                      title={bundle.lesson.title}
                    />
                  ) : bundle && bundle.lesson.video_ref ? (
                    <VideoPlayer
                      key={bundle.lesson.id}
                      provider={bundle.lesson.video_provider}
                      videoRef={bundle.lesson.video_ref}
                      title={bundle.lesson.title}
                      watermarkName={user?.full_name ?? "طالب"}
                      watermarkPhone={user?.phone ?? ""}
                      userId={user?.id}
                      lessonId={bundle.lesson.id}
                      initialPosition={lessonProgress?.last_position_seconds ?? 0}
                      onProgress={(position) => void handleVideoProgress(position)}
                    />
                  ) : (
                    <Card className="grid aspect-video place-items-center p-8 text-center">
                      <div>
                        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-muted text-muted-foreground">
                          <FileText className="size-6" />
                        </span>
                        <p className="mt-3 text-sm font-semibold">محتوى الدرس قيد التجهيز</p>
                        <p className="mt-1 text-xs text-muted-foreground">
                          استخدم التابات تحت للملخص أو الكويز.
                        </p>
                      </div>
                    </Card>
                  )}
                </div>

                {quizOpen && !bundle?.quiz && bundle ? (
                  <div className="mt-3 flex items-center justify-between rounded-xl border border-border bg-card px-4 py-2.5">
                    <span className="text-xs text-muted-foreground">وضع الكويز</span>
                    <Button variant="ghost" size="sm" onClick={() => setQuizOpen(false)}>
                      رجوع للفيديو
                    </Button>
                  </div>
                ) : null}

                {bundle ? (
                  <LessonTabs
                    lesson={bundle.lesson}
                    quiz={bundle.quiz}
                    onOpenQuiz={() => {
                      setQuizOpen(true);
                      window.scrollTo({ top: 100, behavior: "smooth" });
                    }}
                  />
                ) : null}

                <div className="mt-6 flex items-center justify-between gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={!previousLesson}
                    onClick={() => previousLesson && goToLesson(previousLesson.id)}
                  >
                    <ArrowRight />
                    الدرس السابق
                  </Button>
                  <span className="font-en text-[10px] text-muted-foreground">
                    {currentIndex + 1} / {outlineLessons.length}
                  </span>
                  <Button
                    size="sm"
                    disabled={!nextLesson}
                    onClick={() => nextLesson && goToLesson(nextLesson.id)}
                  >
                    الدرس التالي
                    <ArrowLeft />
                  </Button>
                </div>
              </>
            ) : (
              <EmptyState
                icon={BookOpen}
                title="مفيش دروس في الكورس"
                description="الكورس لسه بيتجهّز. ارجع قريب أو تصفح كورس تاني."
                action={
                  <Button asChild>
                    <Link to="/courses">تصفح الكورسات</Link>
                  </Button>
                }
              />
            )}
          </div>

          <aside
            id="course-outline"
            className={cn(
              "lg:sticky lg:top-32",
              mobileContent ? "block" : "hidden lg:block",
            )}
          >
            <Card className="flex flex-col overflow-hidden p-0 lg:max-h-[calc(100svh-9rem)]">
              <div className="border-b border-border p-4">
                <div className="flex items-center gap-3">
                  <ProgressRing value={overallPct} size={58} stroke={6} />
                  <div className="min-w-0">
                    <p className="text-sm font-bold">محتوى الكورس</p>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {completedCount} من {outlineLessons.length} درس مكتمل
                    </p>
                  </div>
                </div>
              </div>

              <div className="min-h-0 flex-1 overflow-y-auto p-2">
                <Accordion
                  type="multiple"
                  key={activeModule?.id ?? "all-modules"}
                  defaultValue={activeModule ? [activeModule.id] : []}
                >
                  {detail.modules.map((module, moduleIndex) => (
                    <AccordionItem
                      key={module.id}
                      value={module.id}
                      className="border-b border-border last:border-b-0"
                    >
                      <AccordionTrigger className="px-2 py-3 text-xs">
                        <span className="flex items-center gap-2">
                          <span className="grid size-6 shrink-0 place-items-center rounded-md bg-primary-soft font-en text-[10px] font-bold text-primary-text">
                            {moduleIndex + 1}
                          </span>
                          <span className="text-start">
                            <span className="block">{module.title}</span>
                            <span className="mt-0.5 block text-[10px] font-normal text-muted-foreground">
                              {module.lessons.length} دروس
                            </span>
                          </span>
                        </span>
                      </AccordionTrigger>
                      <AccordionContent className="pb-2 pt-0">
                        <div className="space-y-0.5">
                          {module.lessons.map((lesson) => (
                            <SidebarLesson
                              key={lesson.id}
                              lesson={lesson}
                              active={lesson.id === activeId}
                              completed={Boolean(progressMap.get(lesson.id)?.completed)}
                              accessible={
                                unlocked || lesson.is_free_preview || lesson.can_open
                              }
                              onSelect={() => goToLesson(lesson.id)}
                            />
                          ))}
                        </div>
                      </AccordionContent>
                    </AccordionItem>
                  ))}
                </Accordion>
              </div>

              <div className="border-t border-border p-3">
                <div className="flex items-center justify-between gap-2">
                  <Button variant="ghost" size="sm" asChild className="text-xs">
                    <Link to={`/courses/${detail.id}`}>
                      <ExternalLink />
                      صفحة الكورس
                    </Link>
                  </Button>
                  <a
                    href={whatsappUrl(
                      SUPPORT_WHATSAPP,
                      `السلام عليكم، عندي سؤال في كورس: ${detail.title}`,
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-foreground"
                  >
                    <MessageCircle className="size-3.5 text-success-text" />
                    مساعدة
                  </a>
                </div>
              </div>
            </Card>
          </aside>
        </div>
      </div>

      <RedeemCodeModal
        open={redeemOpen}
        onOpenChange={setRedeemOpen}
        course={detail}
      />
    </div>
  );
}

function SidebarLesson({
  lesson,
  active,
  completed,
  accessible,
  onSelect,
}: {
  lesson: OutlineLesson;
  active: boolean;
  completed: boolean;
  accessible: boolean;
  onSelect: () => void;
}) {
  const Icon = lessonTypeIcons[lesson.lesson_type] ?? Play;
  return (
    <button
      onClick={onSelect}
      disabled={!accessible}
      className={cn(
        "flex w-full items-center gap-2 rounded-lg px-2 py-2 text-start transition",
        active
          ? "bg-primary-soft text-primary-text"
          : accessible
            ? "text-muted-foreground hover:bg-muted/70 hover:text-foreground"
            : "cursor-not-allowed text-muted-foreground/60",
      )}
    >
      <span
        className={cn(
          "grid size-6 shrink-0 place-items-center rounded-full",
          completed
            ? "bg-success-soft text-success-text"
            : active
              ? "bg-primary text-white"
              : "bg-muted text-muted-foreground",
        )}
      >
        {completed ? (
          <Check className="size-3" />
        ) : !accessible ? (
          <Lock className="size-3" />
        ) : active ? (
          <Play className="size-3 fill-current" />
        ) : (
          <Icon className="size-3" />
        )}
      </span>
      <span className="min-w-0 flex-1 truncate text-[11px] font-medium">{lesson.title}</span>
      <span className="shrink-0 font-en text-[10px] text-muted-foreground">
        {lesson.duration_minutes}د
      </span>
    </button>
  );
}

function PdfStage({ url, title }: { url: string | null; title: string }) {
  const [src, setSrc] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    setFailed(false);
    if (!url) {
      setSrc(null);
      return;
    }
    if (!url.startsWith("storage://")) {
      setSrc(url);
      return;
    }
    setLoading(true);
    setSrc(null);
    data
      .getMediaUrl(url)
      .then((resolved) => alive && setSrc(resolved))
      .catch(() => alive && setFailed(true))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, [url, attempt]);

  if (!url) {
    return (
      <Card className="grid aspect-video place-items-center p-8 text-center">
        <div>
          <FileText className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-semibold">الملخص قيد التجهيز</p>
        </div>
      </Card>
    );
  }

  if (loading) {
    return <Skeleton className="aspect-video w-full rounded-2xl" />;
  }

  if (failed || !src) {
    return (
      <Card className="grid aspect-video place-items-center p-8 text-center">
        <div>
          <FileText className="mx-auto size-8 text-muted-foreground" />
          <p className="mt-3 text-sm font-semibold">تعذّر فتح الملخص</p>
          <p className="mt-1 text-xs text-muted-foreground">جرّب تحميله أو أعد المحاولة.</p>
          <Button className="mt-4" size="sm" onClick={() => setAttempt((value) => value + 1)}>
            إعادة المحاولة
          </Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4">
        <div className="flex items-center gap-2.5">
          <span className="grid size-9 place-items-center rounded-lg bg-danger/10 text-danger">
            <FileText className="size-4" />
          </span>
          <div>
            <p className="text-xs font-bold">ملخص الدرس PDF</p>
            <p className="text-[11px] text-muted-foreground">{title}</p>
          </div>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" asChild>
            <a href={src} target="_blank" rel="noreferrer">
              <ExternalLink />
              فتح
            </a>
          </Button>
          <Button size="sm" asChild>
            <a href={src} download target="_blank" rel="noreferrer">
              تحميل
            </a>
          </Button>
        </div>
      </div>
      <iframe src={src} title={title} className="h-[58vh] w-full bg-white" />
    </div>
  );
}
