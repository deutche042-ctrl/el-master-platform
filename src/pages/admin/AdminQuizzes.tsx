import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Clock,
  FileText,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Trophy,
} from "lucide-react";
import { toast } from "sonner";
import { AdminHeader } from "@/components/admin/AdminHeader";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { EmptyState } from "@/components/common/EmptyState";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { queryKeys } from "@/hooks/useCourses";
import { data } from "@/lib/data";
import type { Question, QuestionSkill } from "@/types/database";
import { cn } from "@/lib/utils";

interface QuestionForm {
  id?: string;
  passage_text: string;
  question_text: string;
  options: string[];
  correct_index: number;
  explanation: string;
  skill_area: QuestionSkill;
  sort_order: string;
}

const SKILL_OPTIONS: Array<{ value: QuestionSkill; label: string }> = [
  { value: "grammar", label: "Grammar" },
  { value: "vocabulary", label: "Vocabulary" },
  { value: "reading", label: "Reading" },
  { value: "writing", label: "Writing" },
  { value: "other", label: "General" },
];

const emptyQuestion: QuestionForm = {
  passage_text: "",
  question_text: "",
  options: ["", "", "", ""],
  correct_index: 0,
  explanation: "",
  skill_area: "other",
  sort_order: "1",
};

export function AdminQuizzes() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [quizTitle, setQuizTitle] = useState("");
  const [quizTime, setQuizTime] = useState("10");
  const [quizPassing, setQuizPassing] = useState("60");
  const [questionForm, setQuestionForm] = useState<QuestionForm | null>(null);
  const [newLessonId, setNewLessonId] = useState("");
  const [confirmTarget, setConfirmTarget] = useState<{
    kind: "quiz" | "question";
    id: string;
    title: string;
  } | null>(null);

  const { data: quizzes = [], isLoading } = useQuery({
    queryKey: queryKeys.adminQuizzes,
    queryFn: () => data.adminListQuizzes(),
  });

  const { data: quizLessons = [] } = useQuery({
    queryKey: ["admin-quiz-lessons"],
    queryFn: () => data.adminListQuizLessons(),
  });

  const selected = quizzes.find((quiz) => quiz.id === selectedId) ?? quizzes[0] ?? null;

  const { data: questions = [], isLoading: questionsLoading } = useQuery({
    queryKey: queryKeys.adminQuestions(selected?.id ?? ""),
    queryFn: () => data.adminListQuestions(selected?.id as string),
    enabled: Boolean(selected?.id),
  });

  const availableLessons = useMemo(
    () => quizLessons.filter((lesson) => !lesson.has_quiz),
    [quizLessons],
  );
  const resolvedLessonId = newLessonId || availableLessons[0]?.lesson_id || "";

  useEffect(() => {
    if (selected) {
      setQuizTitle(selected.title);
      setQuizTime(String(selected.time_limit_minutes));
      setQuizPassing(String(selected.passing_score));
    }
  }, [selected?.id, selected?.title, selected?.time_limit_minutes, selected?.passing_score]);

  const saveQuiz = useMutation({
    mutationFn: () =>
      data.adminSaveQuiz({
        id: selected?.id,
        title: quizTitle.trim(),
        time_limit_minutes: Number(quizTime) || 10,
        passing_score: Number.isFinite(Number(quizPassing)) ? Number(quizPassing) : 60,
      }),
    onSuccess: () => {
      toast.success("تم تحديث إعدادات الكويز");
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminQuizzes });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر حفظ الكويز."),
  });

  const createQuiz = useMutation({
    mutationFn: () => {
      const lesson = availableLessons.find((item) => item.lesson_id === resolvedLessonId);
      return data.adminSaveQuiz({
        lesson_id: resolvedLessonId,
        title: lesson?.title ?? "كويز جديد",
        time_limit_minutes: 10,
        passing_score: 60,
      });
    },
    onSuccess: (quiz) => {
      toast.success("تم إنشاء الكويز — ابدأ بإضافة الأسئلة");
      setSelectedId(quiz.id);
      setNewLessonId("");
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminQuizzes });
      void queryClient.invalidateQueries({ queryKey: ["admin-quiz-lessons"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر إنشاء الكويز."),
  });

  const saveQuestion = useMutation({
    mutationFn: (form: QuestionForm) =>
      data.adminSaveQuestion({
        id: form.id,
        quiz_id: selected?.id,
        passage_text: form.passage_text.trim() || null,
        question_text: form.question_text.trim(),
        options: form.options.map((option) => option.trim()),
        correct_index: form.correct_index,
        explanation: form.explanation.trim(),
        skill_area: form.skill_area,
        sort_order: Number(form.sort_order) || 0,
      }),
    onSuccess: () => {
      toast.success("تم حفظ السؤال");
      setQuestionForm(null);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.adminQuestions(selected?.id ?? ""),
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminQuizzes });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر حفظ السؤال."),
  });

  const deleteQuiz = useMutation({
    mutationFn: (quizId: string) => data.adminDeleteQuiz(quizId),
    onSuccess: () => {
      toast.success("تم حذف الكويز وأسئلته ومحاولات الطلاب المرتبطة بيه");
      setConfirmTarget(null);
      setSelectedId(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminQuizzes });
      void queryClient.invalidateQueries({ queryKey: ["admin-quiz-lessons"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر حذف الكويز."),
  });

  const deleteQuestion = useMutation({
    mutationFn: (questionId: string) => data.adminDeleteQuestion(questionId),
    onSuccess: () => {
      toast.success("تم حذف السؤال");
      setConfirmTarget(null);
      void queryClient.invalidateQueries({
        queryKey: queryKeys.adminQuestions(selected?.id ?? ""),
      });
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminQuizzes });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر حذف السؤال."),
  });

  const openEditQuestion = (question: Question) => {
    setQuestionForm({
      id: question.id,
      passage_text: question.passage_text ?? "",
      question_text: question.question_text,
      options: [...question.options],
      correct_index: question.correct_index,
      explanation: question.explanation,
      skill_area: question.skill_area,
      sort_order: String(question.sort_order),
    });
  };

  const submitQuestion = (event: React.FormEvent) => {
    event.preventDefault();
    if (!questionForm) return;
    if (!questionForm.question_text.trim()) {
      toast.error("اكتب نص السؤال.");
      return;
    }
    if (questionForm.options.some((option) => !option.trim())) {
      toast.error("اكتب الاختيارات الأربعة كلها.");
      return;
    }
    saveQuestion.mutate(questionForm);
  };

  return (
    <div>
      <AdminHeader
        eyebrow="التقييم"
        title="بنك الأسئلة والكويزات"
        description="كل درس كويز ليه أسئلة خاصة. أضف قطعة قراءة اختيارية لعرض الأسئلة في وضع Split View — القطعة ثابتة والأسئلة جنبها."
      />

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
        <div className="space-y-4">
          <Card className="p-3">
            <div className="flex items-center justify-between px-1.5 pb-2">
              <p className="text-xs font-semibold">الكويزات</p>
              <span className="text-[10px] text-muted-foreground">{quizzes.length}</span>
            </div>
            {isLoading ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, index) => (
                  <Skeleton key={index} className="h-14 w-full" />
                ))}
              </div>
            ) : quizzes.length === 0 ? (
              <p className="p-4 text-center text-xs text-muted-foreground">
                مفيش كويزات لسه. أنشئ واحد من تحت.
              </p>
            ) : (
              <div className="max-h-[55vh] space-y-1 overflow-y-auto pe-1">
                {quizzes.map((quiz) => (
                  <button
                    key={quiz.id}
                    onClick={() => setSelectedId(quiz.id)}
                    className={cn(
                      "flex w-full items-start gap-2.5 rounded-xl border p-2.5 text-start transition",
                      quiz.id === selected?.id
                        ? "border-primary/30 bg-primary-soft"
                        : "border-transparent hover:bg-muted",
                    )}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-gold-soft text-gold-text">
                      <Trophy className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold">{quiz.title}</span>
                      <span className="mt-0.5 block truncate text-[10px] text-muted-foreground">
                        {quiz.course_title}
                      </span>
                    </span>
                    <span className="rounded-full bg-muted px-1.5 py-0.5 font-en text-[10px] font-bold">
                      {quiz.question_count}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </Card>

          <Card className="p-4">
            <div className="flex items-center gap-2">
              <span className="grid size-8 place-items-center rounded-lg bg-primary-soft text-primary-text">
                <Plus className="size-4" />
              </span>
              <div>
                <p className="text-xs font-bold">كويز جديد</p>
                <p className="text-[10px] text-muted-foreground">
                  من درس نوعه «كويز» في أي كورس
                </p>
              </div>
            </div>
            {availableLessons.length ? (
              <>
                <Select value={resolvedLessonId} onValueChange={setNewLessonId}>
                  <SelectTrigger className="mt-3 h-9 text-xs">
                    <SelectValue placeholder="اختر درس الكويز" />
                  </SelectTrigger>
                  <SelectContent>
                    {availableLessons.map((lesson) => (
                      <SelectItem key={lesson.lesson_id} value={lesson.lesson_id}>
                        {lesson.title} — {lesson.course_title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button
                  className="mt-2 w-full"
                  size="sm"
                  disabled={!resolvedLessonId || createQuiz.isPending}
                  onClick={() => createQuiz.mutate()}
                >
                  {createQuiz.isPending ? <Loader2 className="animate-spin" /> : <Plus />}
                  إنشاء الكويز
                </Button>
              </>
            ) : (
              <p className="mt-3 rounded-lg border border-dashed border-border p-3 text-[10px] leading-relaxed text-muted-foreground">
                كل دروس الكويزات ليها كويز بالفعل. لو محتاج كويز جديد، أضف درس نوعه
                «كويز» من صفحة الكورسات.
              </p>
            )}
          </Card>
        </div>

        {!selected ? (
          <EmptyState
            icon={ListChecks}
            title="اختار كويز أو أنشئ واحد"
            description="الكويزات مرتبطة بدروس التقييم داخل الكورسات. أنشئ كويز لدرس، وبعدها ضيف الأسئلة والشرح."
          />
        ) : (
          <div className="min-w-0 space-y-5">
            <Card className="p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap gap-1.5">
                    <Badge variant="secondary">{selected.course_title}</Badge>
                    <Badge variant="outline">{selected.lesson_title}</Badge>
                    <Badge variant="gold">
                      <ListChecks className="size-3" />
                      {questions.length} سؤال
                    </Badge>
                  </div>
                  <h2 className="mt-2 text-lg font-bold">إعدادات الكويز</h2>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  className="text-danger hover:bg-danger/10"
                  disabled={deleteQuiz.isPending}
                  onClick={() =>
                    setConfirmTarget({
                      kind: "quiz",
                      id: selected.id,
                      title: selected.title,
                    })
                  }
                >
                  <Trash2 />
                  حذف الكويز
                </Button>
              </div>

              <form
                className="mt-4 grid gap-3 sm:grid-cols-[1.4fr_0.6fr_0.6fr_auto] sm:items-end"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!quizTitle.trim()) return;
                  saveQuiz.mutate();
                }}
              >
                <div className="space-y-1.5">
                  <Label htmlFor="quiz-title">عنوان الكويز</Label>
                  <Input
                    id="quiz-title"
                    value={quizTitle}
                    onChange={(event) => setQuizTitle(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="quiz-time">المدة (دقيقة)</Label>
                  <Input
                    id="quiz-time"
                    type="number"
                    min={1}
                    max={180}
                    value={quizTime}
                    onChange={(event) => setQuizTime(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="quiz-pass">النجاح %</Label>
                  <Input
                    id="quiz-pass"
                    type="number"
                    min={0}
                    max={100}
                    value={quizPassing}
                    onChange={(event) => setQuizPassing(event.target.value)}
                  />
                </div>
                <Button type="submit" disabled={!quizTitle.trim() || saveQuiz.isPending}>
                  {saveQuiz.isPending ? <Loader2 className="animate-spin" /> : null}
                  حفظ
                </Button>
              </form>
            </Card>

            <div>
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold">الأسئلة</h3>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    {questions.length} سؤال • التصحيح بيحصل على السيرفر من الإجابة الصح
                  </p>
                </div>
                <Button
                  size="sm"
                  onClick={() =>
                    setQuestionForm({
                      ...emptyQuestion,
                      options: ["", "", "", ""],
                      sort_order: String(questions.length + 1),
                    })
                  }
                >
                  <Plus />
                  سؤال جديد
                </Button>
              </div>

              {questionsLoading ? (
                <div className="space-y-3">
                  <Skeleton className="h-32 w-full rounded-2xl" />
                  <Skeleton className="h-32 w-full rounded-2xl" />
                </div>
              ) : questions.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-border p-8 text-center">
                  <p className="text-sm font-semibold">مفيش أسئلة</p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    أضف أول سؤال، واختار الإجابة الصح والشرح.
                  </p>
                  <Button
                    size="sm"
                    className="mt-3"
                    onClick={() => setQuestionForm({ ...emptyQuestion })}
                  >
                    <Plus />
                    إضافة سؤال
                  </Button>
                </div>
              ) : (
                <div className="space-y-3">
                  {questions.map((question, index) => (
                    <Card key={question.id} className="p-4">
                      <div className="flex items-start gap-3">
                        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-primary-soft font-en text-[10px] font-bold text-primary-text">
                          {index + 1}
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            {question.passage_text ? (
                              <Badge variant="secondary">
                                <FileText className="size-3" />
                                قطعة قراءة
                              </Badge>
                            ) : null}
                            <Badge variant="outline">
                              <Clock className="size-3" />
                              ترتيب {question.sort_order}
                            </Badge>
                            <Badge variant="secondary">
                              {SKILL_OPTIONS.find(
                                (option) => option.value === question.skill_area,
                              )?.label ?? "General"}
                            </Badge>
                          </div>
                          <p
                            dir="ltr"
                            className="mt-2 font-en text-sm font-semibold leading-relaxed"
                            style={{ textAlign: "left" }}
                          >
                            {question.question_text}
                          </p>
                          <div className="mt-2 grid gap-1 sm:grid-cols-2">
                            {question.options.map((option, optionIndex) => (
                              <div
                                key={optionIndex}
                                dir="ltr"
                                className={cn(
                                  "flex items-center gap-1.5 rounded-md border px-2 py-1.5 font-en text-[11px]",
                                  optionIndex === question.correct_index
                                    ? "border-success/35 bg-success-soft text-success-text"
                                    : "border-border text-muted-foreground",
                                )}
                              >
                                <span className="font-bold">
                                  {String.fromCharCode(65 + optionIndex)}
                                </span>
                                <span className="flex-1">{option}</span>
                              </div>
                            ))}
                          </div>
                          {question.explanation ? (
                            <p className="mt-2 rounded-lg bg-muted/50 p-2 text-[10px] leading-relaxed text-muted-foreground">
                              <span className="font-semibold text-foreground">الشرح:</span>{" "}
                              {question.explanation}
                            </p>
                          ) : null}
                        </div>
                        <div className="flex shrink-0 flex-col gap-1">
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            onClick={() => openEditQuestion(question)}
                            aria-label="تعديل السؤال"
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            size="icon-sm"
                            variant="ghost"
                            className="text-danger hover:bg-danger/10"
                            onClick={() =>
                              setConfirmTarget({
                                kind: "question",
                                id: question.id,
                                title: question.question_text,
                              })
                            }
                            aria-label="حذف السؤال"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </div>

      <Dialog
        open={questionForm !== null}
        onOpenChange={(open) => !open && setQuestionForm(null)}
      >
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {questionForm?.id ? "تعديل السؤال" : "سؤال جديد"}
            </DialogTitle>
            <DialogDescription>
              الأسئلة الإنجليزية بتتعرض LTR تلقائيًا. القطعة اختيارية وبتظهر في Split
              View ثابت جانب الأسئلة.
            </DialogDescription>
          </DialogHeader>

          {questionForm ? (
            <form className="space-y-4" onSubmit={submitQuestion}>
              <div className="space-y-1.5">
                <Label htmlFor="passage">
                  قطعة القراءة (اختياري)
                </Label>
                <Textarea
                  id="passage"
                  dir="ltr"
                  value={questionForm.passage_text}
                  onChange={(event) =>
                    setQuestionForm({ ...questionForm, passage_text: event.target.value })
                  }
                  placeholder="Paste the English passage here..."
                  className="min-h-28 font-en text-start text-sm leading-relaxed"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="question-text">نص السؤال</Label>
                <Textarea
                  id="question-text"
                  dir="ltr"
                  value={questionForm.question_text}
                  onChange={(event) =>
                    setQuestionForm({ ...questionForm, question_text: event.target.value })
                  }
                  placeholder="What is the main idea of the passage?"
                  className="min-h-16 font-en text-start"
                />
              </div>

              <div className="space-y-1.5">
                <Label>مهارة السؤال</Label>
                <Select
                  value={questionForm.skill_area}
                  onValueChange={(value) =>
                    setQuestionForm({
                      ...questionForm,
                      skill_area: value as QuestionSkill,
                    })
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {SKILL_OPTIONS.map((option) => (
                      <SelectItem key={option.value} value={option.value}>
                        {option.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-[10px] text-muted-foreground">
                  التصنيف ده هو أساس تقرير نقاط الضعف في صفحة الطالب.
                </p>
              </div>

              <div className="space-y-2">
                <Label>الاختيارات — دوس على الحرف لتحديد الإجابة الصح</Label>
                {questionForm.options.map((option, index) => (
                  <div key={index} className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setQuestionForm({ ...questionForm, correct_index: index })
                      }
                      className={cn(
                        "grid size-8 shrink-0 place-items-center rounded-lg border font-en text-xs font-bold transition",
                        questionForm.correct_index === index
                          ? "border-success bg-success text-white"
                          : "border-border text-muted-foreground hover:border-success/40",
                      )}
                      aria-label={`تحديد ${String.fromCharCode(65 + index)} كإجابة صحيحة`}
                    >
                      {questionForm.correct_index === index ? (
                        <Trophy className="size-3.5" />
                      ) : (
                        String.fromCharCode(65 + index)
                      )}
                    </button>
                    <Input
                      dir="ltr"
                      value={option}
                      onChange={(event) => {
                        const next = [...questionForm.options];
                        next[index] = event.target.value;
                        setQuestionForm({ ...questionForm, options: next });
                      }}
                      placeholder={`Option ${String.fromCharCode(65 + index)}`}
                      className="font-en text-start"
                    />
                  </div>
                ))}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="explanation">شرح الإجابة الصح</Label>
                <Textarea
                  id="explanation"
                  value={questionForm.explanation}
                  onChange={(event) =>
                    setQuestionForm({ ...questionForm, explanation: event.target.value })
                  }
                  placeholder="اشرح للطالب ليه دي الإجابة الصح، وإيه الخطأ الشائع..."
                  className="min-h-20"
                />
              </div>

              <div className="w-32 space-y-1.5">
                <Label htmlFor="question-order">الترتيب</Label>
                <Input
                  id="question-order"
                  type="number"
                  min={0}
                  value={questionForm.sort_order}
                  onChange={(event) =>
                    setQuestionForm({ ...questionForm, sort_order: event.target.value })
                  }
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setQuestionForm(null)}>
                  إلغاء
                </Button>
                <Button type="submit" disabled={saveQuestion.isPending}>
                  {saveQuestion.isPending ? <Loader2 className="animate-spin" /> : null}
                  حفظ السؤال
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onOpenChange={(open) => !open && setConfirmTarget(null)}
        title={
          confirmTarget?.kind === "quiz" ? "حذف الكويز؟" : "حذف السؤال؟"
        }
        description={
          confirmTarget?.kind === "quiz"
            ? `هيتم حذف "${confirmTarget.title}" وأسئلته وكل محاولات الطلاب المرتبطة بيه نهائيًا. لو الكويز عليه محاولات، استخدم إخفاء/تعطيل بدل الحذف.`
            : "هيتم حذف السؤال من بنك الأسئلة. المحاولات القديمة هتفضل محفوظة، لكن السؤال مش هيتعرض في المحاولات الجديدة."
        }
        confirmLabel={confirmTarget?.kind === "quiz" ? "حذف الكويز" : "حذف السؤال"}
        pending={deleteQuiz.isPending || deleteQuestion.isPending}
        onConfirm={() => {
          if (!confirmTarget) return;
          if (confirmTarget.kind === "quiz") deleteQuiz.mutate(confirmTarget.id);
          else deleteQuestion.mutate(confirmTarget.id);
        }}
      />
    </div>
  );
}
