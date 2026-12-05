import { useEffect, useState } from "react";
import {
  Check,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  FileText,
  Lightbulb,
  ListChecks,
  Trophy,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { Lesson, QuizForStudent } from "@/types/database";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/utils";
import { data } from "@/lib/data";

export function LessonTabs({
  lesson,
  quiz,
  completed,
  onComplete,
  onOpenQuiz,
  completing,
}: {
  lesson: Lesson;
  quiz: QuizForStudent | null;
  completed: boolean;
  onComplete: () => void;
  onOpenQuiz: () => void;
  completing?: boolean;
}) {
  const { user } = useAuth();
  const notesKey = `elmestar.notes.${user?.id ?? "guest"}.${lesson.id}`;
  const [pdfSrc, setPdfSrc] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    if (!lesson.pdf_url) {
      setPdfSrc(null);
      return;
    }
    if (!lesson.pdf_url.startsWith("storage://")) {
      setPdfSrc(lesson.pdf_url);
      return;
    }
    data
      .getMediaUrl(lesson.pdf_url)
      .then((url) => alive && setPdfSrc(url))
      .catch(() => alive && setPdfSrc(null));
    return () => {
      alive = false;
    };
  }, [lesson.pdf_url]);
  const [notes, setNotes] = useState("");
  const [savedAt, setSavedAt] = useState<string | null>(null);

  useEffect(() => {
    setNotes(window.localStorage.getItem(notesKey) ?? "");
    setSavedAt(null);
  }, [notesKey]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      window.localStorage.setItem(notesKey, notes);
      if (notes.trim()) {
        setSavedAt(
          new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
            hour: "2-digit",
            minute: "2-digit",
          }).format(new Date()),
        );
      }
    }, 500);
    return () => window.clearTimeout(timer);
  }, [notes, notesKey]);

  return (
    <Tabs defaultValue="overview" className="mt-5">
      <TabsList className="flex h-auto w-full flex-wrap items-center justify-start gap-2 border-b border-border bg-transparent p-0 pb-3">
        {[
          { value: "overview", label: "نظرة عامة" },
          { value: "pdf", label: "المذكرات (PDF)" },
          { value: "quiz", label: "الكويز" },
          { value: "notes", label: "ملاحظاتي" },
        ].map((tab) => (
          <TabsTrigger
            key={tab.value}
            value={tab.value}
            className="h-auto flex-none rounded-xl px-4 py-2 text-xs font-bold text-muted-foreground hover:bg-muted data-[state=active]:!bg-primary data-[state=active]:!text-primary-foreground data-[state=active]:!shadow-none"
          >
            {tab.label}
          </TabsTrigger>
        ))}
      </TabsList>

      <TabsContent value="overview">
        <Card className="p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold">عن الدرس</h3>
              <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
                {lesson.lesson_type === "explanation"
                  ? "شرح مبسّط ومتدرّج للدرس، بأمثلة من المنهج وطريقة تفكير تنفعك في الامتحان — مش حفظ."
                  : lesson.lesson_type === "homework_solution"
                    ? "حل الواجب خطوة بخطوة، مع توضيح الأخطاء الشائعة وإزاي تتجنبها في الامتحان."
                    : lesson.lesson_type === "pdf"
                      ? "ملخص مركّز للدرس: أهم النقاط، الكلمات، والقواعد في صفحات قليلة تقدر تراجعها بسرعة."
                      : "كويز تفاعلي بيقيس فهمك للدرس، بتصحيح فوري وشرح سبب كل إجابة."}
              </p>
            </div>
            <Button
              size="sm"
              variant={completed ? "success" : "outline"}
              onClick={onComplete}
              disabled={completed || completing}
            >
              {completed ? <CheckCircle2 /> : <Check />}
              {completed ? "الدرس مكتمل" : completing ? "جاري الحفظ..." : "علّم كمكتمل"}
            </Button>
          </div>

          <div className="mt-5 grid gap-3 sm:grid-cols-2">
            {[
              "فهم الفكرة الأساسية للدرس",
              "كلمات وتعبيرات جديدة في سياق",
              "تطبيق القاعدة على أسئلة الامتحان",
              "أخطاء شائعة وإزاي تتجنبها",
            ].map((item) => (
              <div key={item} className="flex items-start gap-2 text-xs text-muted-foreground">
                <span className="mt-0.5 grid size-4 shrink-0 place-items-center rounded-full bg-success-soft text-success">
                  <Check className="size-2.5" />
                </span>
                {item}
              </div>
            ))}
          </div>

          <div className="mt-5 flex items-start gap-3 rounded-xl border border-gold/20 bg-gold-soft/50 p-3.5">
            <Lightbulb className="mt-0.5 size-4 shrink-0 text-gold" />
            <p className="text-xs leading-relaxed text-muted-foreground">
              <span className="font-semibold text-foreground">نصيحة:</span> خد ملاحظاتك وإنت
              بتشوف الفيديو، وبعدها حل الكويز على طول — المعلومة بتثبت أكتر لما تتختبر
              فورًا.
            </p>
          </div>
        </Card>
      </TabsContent>

      <TabsContent value="pdf">
        {pdfSrc ? (
          <Card className="overflow-hidden p-0">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4 sm:p-5">
              <div className="flex items-center gap-3">
                <span className="grid size-10 place-items-center rounded-xl bg-danger/10 text-danger">
                  <FileText className="size-5" />
                </span>
                <div>
                  <p className="text-sm font-bold">ملخص الدرس</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    ملف PDF — تقدر تقرأه هنا أو تنزّله.
                  </p>
                </div>
              </div>
              <div className="flex gap-2">
                <Button variant="outline" size="sm" asChild>
                  <a href={pdfSrc} target="_blank" rel="noreferrer">
                    <ExternalLink />
                    فتح
                  </a>
                </Button>
                <Button size="sm" asChild>
                  <a href={pdfSrc} download target="_blank" rel="noreferrer">
                    <Download />
                    تحميل
                  </a>
                </Button>
              </div>
            </div>
            <iframe
              src={pdfSrc}
              title={`ملخص ${lesson.title}`}
              className="h-[55vh] w-full bg-white"
              loading="lazy"
            />
            <p className="border-t border-border p-3 text-center text-[10px] text-muted-foreground">
              لو الملف مش ظاهر هنا، اضغط «فتح» لعرضه في تاب جديد.
            </p>
          </Card>
        ) : (
          <Card className="p-6 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-xl bg-muted text-muted-foreground">
              <FileText className="size-5" />
            </span>
            <p className="mt-3 text-sm font-semibold">مفيش ملخص PDF للدرس ده</p>
            <p className="mt-1 text-xs text-muted-foreground">
              الملخصات متاحة في دروس الوحدات والمراجعات. جرّب باقي التابات.
            </p>
          </Card>
        )}
      </TabsContent>

      <TabsContent value="quiz">
        {quiz ? (
          <Card className="overflow-hidden p-0">
            <div className="grid gap-5 p-5 sm:grid-cols-[1fr_auto] sm:items-center sm:p-6">
              <div className="flex items-start gap-3">
                <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-gold-soft text-gold">
                  <Trophy className="size-5" />
                </span>
                <div>
                  <h3 className="text-base font-bold">{quiz.title}</h3>
                  <div className="mt-2 flex flex-wrap gap-1.5 text-[10px]">
                    <Badge variant="secondary">{quiz.questions.length} سؤال</Badge>
                    <Badge variant="secondary">
                      <Clock className="size-3" />
                      {quiz.time_limit_minutes} دقيقة
                    </Badge>
                    <Badge variant="gold">النجاح {quiz.passing_score}%</Badge>
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                    كويز بيتصحح فورًا، وبعد التسليم بتشوف الإجابة الصح وشرحها لكل سؤال.
                  </p>
                </div>
              </div>
              <Button onClick={onOpenQuiz} disabled={!quiz.questions.length}>
                <ListChecks />
                ابدأ الكويز
              </Button>
            </div>
          </Card>
        ) : (
          <Card className="p-6 text-center">
            <span className="mx-auto grid size-12 place-items-center rounded-xl bg-muted text-muted-foreground">
              <ListChecks className="size-5" />
            </span>
            <p className="mt-3 text-sm font-semibold">مفيش كويز مرفق بالدرس ده</p>
            <p className="mt-1 text-xs text-muted-foreground">
              الكويزات موجودة في دروس التقييم. افتح درس كويز من قائمة الدروس.
            </p>
          </Card>
        )}
      </TabsContent>

      <TabsContent value="notes">
        <Card className="p-5 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold">ملاحظاتك</h3>
              <p className="mt-1 text-xs text-muted-foreground">
                بتتحفظ تلقائيًا على الجهاز ده، ومش بتظهر لحد تاني.
              </p>
            </div>
            <span
              className={cn(
                "text-[10px]",
                savedAt ? "text-success" : "text-muted-foreground",
              )}
            >
              {savedAt ? `اتحفظ ${savedAt}` : "لسه مفيش حفظ"}
            </span>
          </div>
          <textarea
            value={notes}
            onChange={(event) => setNotes(event.target.value)}
            placeholder="اكتب هنا أهم نقطة، كلمة جديدة، أو قاعدة محتاج تراجعها..."
            className="mt-4 min-h-52 w-full resize-y rounded-xl border border-border bg-background p-4 text-sm leading-relaxed outline-none transition focus:border-primary focus:ring-4 focus:ring-primary/15"
          />
          <div className="mt-3 flex items-center justify-between">
            <span className="text-[10px] text-muted-foreground">
              {notes.trim() ? `${notes.trim().split(/\s+/).length} كلمة` : "ابدأ الكتابة..."}
            </span>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setNotes("");
                window.localStorage.removeItem(notesKey);
                setSavedAt(null);
              }}
              disabled={!notes}
            >
              مسح الملاحظات
            </Button>
          </div>
        </Card>
      </TabsContent>
    </Tabs>
  );
}
