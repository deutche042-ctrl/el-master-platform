import { useEffect, useMemo, useRef, useState } from "react";
import confetti from "canvas-confetti";
import { ArrowRight, Check, CheckCircle2, Clock, Loader2, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { SplitComprehension } from "@/components/quiz/SplitComprehension";
import { useAuth } from "@/hooks/useAuth";
import { useQuizSession, useSubmitAttempt } from "@/hooks/useCourses";
import type { AttemptResult, QuizForStudent } from "@/types/database";
import { cn, percent } from "@/lib/utils";
import { trackEvent } from "@/lib/analytics";
import { AnimatedNumber } from "@/components/common/AnimatedNumber";
import { SuccessMark } from "@/components/common/SuccessMark";

const letters = ["A", "B", "C", "D"];

interface QuizDraft {
  answers: Record<string, number | null>;
}

function draftKeyFor(userId: string | undefined, quizId: string) {
  return `elmestar.quiz-draft.${userId ?? "guest"}.${quizId}`;
}

function readDraft(key: string): QuizDraft | null {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<QuizDraft>;
    if (!parsed || !parsed.answers || typeof parsed.answers !== "object") {
      return null;
    }
    return { answers: parsed.answers as Record<string, number | null> };
  } catch {
    return null;
  }
}

function writeDraft(key: string, draft: QuizDraft) {
  try {
    window.localStorage.setItem(key, JSON.stringify(draft));
  } catch {
    /* storage can be unavailable in private mode */
  }
}

function clearDraft(key: string) {
  try {
    window.localStorage.removeItem(key);
  } catch {
    /* ignore */
  }
}

export function QuizEngine({
  quiz,
  lessonTitle,
  onSubmitted,
  onCompleteLesson,
  onExit,
}: {
  quiz: QuizForStudent;
  lessonTitle: string;
  onSubmitted?: (result: AttemptResult) => void;
  onCompleteLesson?: () => void;
  onExit?: () => void;
}) {
  const submitAttempt = useSubmitAttempt();
  const { user } = useAuth();
  const {
    data: session,
    isLoading: sessionLoading,
    isError: sessionFailed,
    error: sessionError,
    refetch: refetchSession,
  } = useQuizSession(quiz.id, quiz.questions.length > 0);
  const draftKey = draftKeyFor(user?.id, quiz.id);
  const [initialDraft] = useState(() => readDraft(draftKey));
  const [answers, setAnswers] = useState<Record<string, number | null>>(
    initialDraft?.answers ?? {},
  );
  const [secondsLeft, setSecondsLeft] = useState(quiz.time_limit_minutes * 60);
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [retrying, setRetrying] = useState(false);
  const submitRef = useRef<(auto?: boolean) => void>(() => {});
  const submittingRef = useRef(false);
  const autoSubmittedRef = useRef(false);
  const warnedRef = useRef({ five: false, one: false });
  const deadline = session ? new Date(session.expires_at).getTime() : 0;
  const serverOffsetMs = useMemo(
    () =>
      session?.server_now
        ? Date.now() - new Date(session.server_now).getTime()
        : 0,
    [session?.server_now],
  );

  const passage =
    quiz.questions.find((question) => question.passage_text)?.passage_text ?? null;
  const answeredCount = quiz.questions.filter(
    (item) => answers[item.id] !== undefined && answers[item.id] !== null,
  ).length;
  const reviewByQuestion = new Map(
    (result?.review ?? []).map((row) => [row.question_id, row]),
  );

  const submit = async (auto = false) => {
    if (submittingRef.current || submitted || !session) return;
    submittingRef.current = true;
    setSubmitting(true);
    try {
      const payload: Record<string, number | null> = {};
      quiz.questions.forEach((item) => {
        payload[item.id] = answers[item.id] ?? null;
      });
      const output = await submitAttempt.mutateAsync({
        sessionId: session.id,
        answers: payload,
      });
      setResult(output);
      setSubmitted(true);
      clearDraft(draftKey);
      const pct = percent(output.attempt.score, output.attempt.total_questions);
      if (pct >= quiz.passing_score) {
        confetti({
          particleCount: 140,
          spread: 80,
          startVelocity: 45,
          origin: { y: 0.6 },
          colors: ["#BE123C", "#F59E0B", "#10B981", "#E11D48"],
        });
        onCompleteLesson?.();
        toast.success(
          `نتيجة ممتازة: ${output.attempt.score}/${output.attempt.total_questions}`,
        );
      } else {
        toast.message(auto ? "انتهى الوقت — تم تسليم الكويز" : "تم تسليم الكويز", {
          description: "راجع الإجابات والشرح، وحاول تاني عشان تحسّن نتيجتك.",
        });
      }
      onSubmitted?.(output);
      trackEvent("quiz_submitted", {
        quiz_id: quiz.id,
        result: pct >= quiz.passing_score ? "passed" : "failed",
      });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر تسليم الكويز.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };
  submitRef.current = submit;

  useEffect(() => {
    if (!session) return;
    setSecondsLeft(
      Math.max(
        0,
        Math.ceil(
          (new Date(session.expires_at).getTime() - (Date.now() - serverOffsetMs)) / 1000,
        ),
      ),
    );
    autoSubmittedRef.current = false;
    warnedRef.current = { five: false, one: false };
    setRetrying(false);
    trackEvent("quiz_started", {
      quiz_id: quiz.id,
      attempt: session.attempt_no,
    });
  }, [
    quiz.id,
    serverOffsetMs,
    session?.id,
    session?.expires_at,
    session?.attempt_no,
  ]);

  useEffect(() => {
    if (submitted || !session || retrying) return;
    const tick = () => {
      const remaining = Math.max(
        0,
        Math.ceil((deadline - (Date.now() - serverOffsetMs)) / 1000),
      );
      setSecondsLeft(remaining);
      if (remaining <= 0 && !autoSubmittedRef.current) {
        autoSubmittedRef.current = true;
        submitRef.current(true);
      }
    };
    tick();
    const timer = window.setInterval(tick, 500);
    return () => window.clearInterval(timer);
  }, [deadline, retrying, serverOffsetMs, submitted, session]);

  useEffect(() => {
    if (submitted) return;
    writeDraft(draftKey, { answers });
  }, [answers, draftKey, submitted]);

  useEffect(() => {
    if (submitted) return;
    if (quiz.time_limit_minutes > 5 && !warnedRef.current.five && secondsLeft <= 300 && secondsLeft > 60) {
      warnedRef.current.five = true;
      toast.warning("فاضل 5 دقايق على انتهاء وقت الكويز.");
    }
    if (!warnedRef.current.one && secondsLeft <= 60 && secondsLeft > 0) {
      warnedRef.current.one = true;
      toast.error("فاضل دقيقة واحدة — راجع إجاباتك وسلّم.");
    }
  }, [secondsLeft, submitted, quiz.time_limit_minutes]);

  useEffect(() => {
    if (submitted) return;
    const handler = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [submitted]);

  const retry = () => {
    clearDraft(draftKey);
    setAnswers({});
    setResult(null);
    setSubmitted(false);
    setSubmitting(false);
    submittingRef.current = false;
    setRetrying(true);
    void refetchSession();
    window.scrollTo({ top: 90, behavior: "smooth" });
  };

  const handleSubmitClick = () => {
    if (submitted || retrying) return;
    const unanswered = quiz.questions.length - answeredCount;
    if (
      unanswered > 0 &&
      !window.confirm(`فيه ${unanswered} سؤال لسه مش متجاوب. متأكد إنك عايز تسلّم؟`)
    )
      return;
    void submit();
  };

  if (quiz.questions.length === 0) {
    return (
      <Card className="p-8 text-center">
        <p className="text-sm font-bold">الكويز لسه بيتجهز</p>
        <p className="mt-1 text-xs text-muted-foreground">
          الأسئلة هتظهر هنا أول ما تكون جاهزة. جرّب باقي دروس الكورس.
        </p>
      </Card>
    );
  }

  if (sessionLoading) {
    return (
      <Card className="grid min-h-56 place-items-center p-8 text-center">
        <div>
          <Loader2 className="mx-auto size-7 animate-spin text-primary-text" />
          <p className="mt-3 text-sm font-bold">بنجهّز جلسة الكويز…</p>
          <p className="mt-1 text-xs text-muted-foreground">
            مؤقت هذه المحاولة محفوظ على السيرفر.
          </p>
        </div>
      </Card>
    );
  }

  if (sessionFailed || !session) {
    return (
      <Card className="grid min-h-56 place-items-center p-8 text-center">
        <div>
          <p className="text-sm font-bold">تعذّر بدء جلسة الكويز</p>
          <p className="mx-auto mt-1 max-w-md text-xs leading-relaxed text-muted-foreground">
            {sessionError instanceof Error
              ? sessionError.message
              : "لو استهلكت الحد الأقصى للمحاولات، راجع الدرس أولًا ثم تواصل مع الدعم."}
          </p>
          <Button className="mt-4" size="sm" onClick={() => void refetchSession()}>
            إعادة المحاولة
          </Button>
        </div>
      </Card>
    );
  }

  const pct = result
    ? percent(result.attempt.score, result.attempt.total_questions)
    : 0;
  const passed = pct >= quiz.passing_score;
  const timeCritical = secondsLeft <= 60;

  return (
    <div className="space-y-5">
      {/* Exam header */}
      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            {onExit ? (
              <button
                type="button"
                onClick={onExit}
                className="rounded-xl bg-muted px-3 py-1.5 text-xs font-bold text-foreground transition hover:text-primary-text"
              >
                <ArrowRight className="size-4" /> رجوع للدرس
              </button>
            ) : null}
            <div>
              <h2 className="text-base font-extrabold sm:text-lg">{quiz.title}</h2>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {lessonTitle} • المحاولة الحالية {session.attempt_no} من 3 • بعدها{" "}
                {session.attempts_left} محاولات متاحة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <span
              className={cn(
                "flex items-center gap-1.5 rounded-xl border px-3.5 py-1.5 font-en text-sm font-bold",
                timeCritical
                  ? "border-rose-300 bg-rose-50 text-[#BE123C] dark:border-rose-800 dark:bg-rose-950/60"
                  : "border-rose-200/70 bg-rose-50 text-[#BE123C] dark:border-rose-800 dark:bg-rose-950/40",
              )}
            >
              <Clock className="size-4" />
              {clock(secondsLeft)}
            </span>
            <Button
              onClick={handleSubmitClick}
              disabled={submitting || submitted || retrying}
              variant={submitted ? "success" : "default"}
              className="px-4 sm:px-5"
            >
              {submitting ? (
                <Loader2 className="animate-spin" />
              ) : submitted ? (
                <CheckCircle2 />
              ) : null}
              {submitted ? "تم التسليم" : "تسليم الإجابات"}
            </Button>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-2">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <span>تم حل:</span>
            <strong className="font-en text-foreground">
              {answeredCount} / {quiz.questions.length}
            </strong>
          </div>
          <div className="flex items-center gap-1.5">
            {quiz.questions.map((question, index) => {
              const review = reviewByQuestion.get(question.id);
              const isAnswered =
                answers[question.id] !== undefined && answers[question.id] !== null;
              return (
                <span
                  key={question.id}
                  className={cn(
                    "flex size-7 items-center justify-center rounded-lg font-en text-xs font-bold",
                    submitted && review
                      ? review.is_correct
                        ? "bg-emerald-600 text-white"
                        : "bg-rose-600 text-white"
                      : isAnswered
                        ? "bg-[#BE123C] text-white"
                        : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400",
                  )}
                >
                  {index + 1}
                </span>
              );
            })}
          </div>
        </div>
      </Card>

      {/* Result banner */}
      {submitted && result ? (
        <div
          className={cn(
            "flex flex-wrap items-center justify-between gap-4 rounded-2xl border p-5",
            passed
              ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40"
              : "border-rose-200 bg-rose-50 dark:border-rose-800 dark:bg-rose-950/40",
          )}
        >
          <div className="flex items-start gap-3">
            {passed ? (
              <SuccessMark className="mt-1 text-emerald-600 dark:text-emerald-400">
                <CheckCircle2 className="size-6" />
              </SuccessMark>
            ) : null}
            <div>
              <div
                className={cn(
                  "text-xs font-bold",
                  passed
                    ? "text-emerald-700 dark:text-emerald-400"
                    : "text-rose-700 dark:text-rose-300",
                )}
              >
                نتيجة الاختبار
              </div>
              <div className="mt-0.5 text-xl font-black text-foreground">
                {passed ? "أحسنت! درجتك: " : "درجتك: "}
                <AnimatedNumber value={result.attempt.score} /> من{" "}
                {result.attempt.total_questions}
                {!passed ? " — محتاج مراجعة" : ""}
                <span className="ms-2 font-en text-sm font-bold text-muted-foreground">
                  <AnimatedNumber value={pct} suffix="%" />
                </span>
              </div>
              <p className="mt-1 text-[11px] text-muted-foreground">
                {passed
                  ? "راجع الشرح تحت، وكمّل الدرس اللي بعده."
                  : `النجاح يبدأ من ${quiz.passing_score}% — جرّب تاني بعد المراجعة.`}
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            onClick={retry}
            disabled={retrying || session.attempts_left <= 0}
            className="bg-white dark:bg-slate-900"
          >
            <RotateCcw />
            {retrying
              ? "بنجهّز محاولة جديدة…"
              : session.attempts_left <= 0
                ? "انتهت المحاولات"
                : "إعادة المحاولة"}
          </Button>
        </div>
      ) : null}

      {/* Split view */}
      <SplitComprehension passage={passage}>
        {quiz.questions.map((question, index) => {
          const review = reviewByQuestion.get(question.id);
          const selected = answers[question.id];
          return (
            <Card key={question.id} className="space-y-3 p-5 shadow-sm">
              <div className="flex items-start gap-3">
                <span
                  className={cn(
                    "flex size-7 shrink-0 items-center justify-center rounded-full font-en text-xs font-bold",
                    submitted && review
                      ? review.is_correct
                        ? "bg-emerald-600 text-white"
                        : "bg-rose-600 text-white"
                      : selected !== undefined && selected !== null
                        ? "bg-[#BE123C] text-white"
                        : "bg-muted text-muted-foreground",
                  )}
                >
                  {index + 1}
                </span>
                <p
                  dir="ltr"
                  className="pt-0.5 font-en text-sm font-bold leading-relaxed sm:text-base"
                  style={{ textAlign: "left" }}
                >
                  {question.question_text}
                </p>
              </div>

              <div className="space-y-2">
                {question.options.map((option, optionIndex) => {
                  const isCorrect =
                    submitted && review?.correct_index === optionIndex;
                  const isWrongSelected =
                    submitted &&
                    review?.your_index === optionIndex &&
                    review.correct_index !== optionIndex;
                  const isSelected =
                    !submitted && answers[question.id] === optionIndex;
                  return (
                    <button
                      key={optionIndex}
                      type="button"
                      disabled={submitted || retrying}
                      onClick={() =>
                        setAnswers((previous) => ({
                          ...previous,
                          [question.id]: optionIndex,
                        }))
                      }
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-colors",
                        isCorrect
                          ? "border-emerald-500 bg-emerald-50 font-bold text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                          : isWrongSelected
                            ? "border-rose-500 bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                            : isSelected
                              ? "border-[#BE123C] bg-rose-50 font-bold dark:bg-rose-950/30"
                              : "border-border hover:border-[#BE123C]",
                        submitted && "cursor-default",
                      )}
                    >
                      <span
                        className={cn(
                          "flex size-7 shrink-0 items-center justify-center rounded-lg font-en text-xs font-bold",
                          isCorrect
                            ? "bg-emerald-600 text-white"
                            : isWrongSelected
                              ? "bg-rose-600 text-white"
                              : isSelected
                                ? "bg-[#BE123C] text-white"
                                : "bg-muted text-muted-foreground",
                        )}
                      >
                        {letters[optionIndex]}
                      </span>
                      <span
                        dir="ltr"
                        className="flex-1 font-en text-[13px] leading-relaxed sm:text-sm"
                        style={{ textAlign: "left" }}
                      >
                        {option}
                      </span>
                      {isCorrect ? <Check className="size-4 shrink-0" /> : null}
                    </button>
                  );
                })}
              </div>

              {submitted && review ? (
                <div className="rounded-xl border border-border bg-muted/60 p-3.5 text-xs leading-relaxed text-muted-foreground">
                  <strong className="text-foreground">شرح الإجابة: </strong>
                  {review.explanation}
                </div>
              ) : null}
            </Card>
          );
        })}
      </SplitComprehension>

      <p className="flex items-center justify-center gap-1.5 text-[10px] text-muted-foreground">
        <Clock className="size-3" />
        الوقت المتبقي {clock(secondsLeft)} — الكويز هيتسلم تلقائيًا عند انتهاء الوقت
      </p>
    </div>
  );
}

function clock(seconds: number) {
  const total = Math.max(0, seconds);
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
