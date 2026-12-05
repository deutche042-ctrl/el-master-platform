import { Link } from "react-router-dom";
import { CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Course, CourseStat } from "@/types/database";
import {
  cn,
  COURSE_GRADIENTS,
  COURSE_TYPE_LABELS,
  GRADE_SHORT,
  formatNumber,
} from "@/lib/utils";

export function CourseCover({
  course,
  className,
  size = "card",
}: {
  course: Course;
  className?: string;
  size?: "card" | "hero";
}) {
  const gradient = COURSE_GRADIENTS[course.course_type] ?? COURSE_GRADIENTS.unit;
  return (
    <div
      className={cn(
        "relative overflow-hidden bg-gradient-to-br text-white",
        gradient,
        size === "card" ? "aspect-[16/9]" : "aspect-[16/10] sm:aspect-[16/9]",
        className,
      )}
    >
      {course.thumbnail_url ? (
        <>
          <img
            src={course.thumbnail_url}
            alt=""
            aria-hidden
            className="absolute inset-0 size-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-l from-black/70 via-black/35 to-black/55" />
        </>
      ) : (
        <>
          <div className="hero-dots absolute inset-0 opacity-40" />
          <div className="absolute inset-0 bg-gradient-to-l from-black/25 via-transparent to-black/10" />
          <span
            className={cn(
              "pointer-events-none absolute bottom-4 left-4 overflow-hidden rounded-full border-2 border-white/30 shadow-lg",
              size === "card" ? "size-12" : "size-16",
            )}
          >
            <img
              src="/images/teacher/course.jpg"
              alt=""
              aria-hidden
              className="size-full object-cover object-top"
            />
          </span>
        </>
      )}
      <div className="relative z-10 flex h-full max-w-[60%] flex-col justify-between p-5">
        <div className="flex items-start justify-between gap-2">
          <span className="rounded-md bg-[#F59E0B] px-2 py-0.5 text-[10px] font-extrabold text-[#0F172A]">
            {COURSE_TYPE_LABELS[course.course_type]}
          </span>
        </div>
        <div>
          <p className="font-en text-[10px] font-semibold uppercase tracking-[0.22em] text-white/70">
            English · Secondary
          </p>
          <p className={cn("mt-1 font-en font-extrabold", size === "card" ? "text-2xl" : "text-3xl")}>
            G{course.grade_level}
          </p>
          <p className="mt-1 text-xs font-bold text-amber-300">{GRADE_SHORT[course.grade_level]}</p>
        </div>
      </div>
      <span className="absolute bottom-3 left-3 text-xs text-amber-300/80">✦</span>
      <span className="absolute right-3 top-3 text-sm text-white/60">✦</span>
    </div>
  );
}

export function CourseCard({
  course,
  stat,
  enrolled = false,
  className,
  onRedeem,
}: {
  course: Course;
  stat?: CourseStat;
  enrolled?: boolean;
  className?: string;
  onRedeem?: () => void;
}) {
  const gradient = COURSE_GRADIENTS[course.course_type] ?? COURSE_GRADIENTS.unit;
  const lessons = stat?.total_lessons ?? 0;
  const quizzes = stat?.total_quizzes ?? 0;
  const price = course.is_free
    ? "مجاني تماماً"
    : `${formatNumber(course.price_display ?? 0)} جنيه`;

  const startHref =
    enrolled || course.is_free ? `/learn/${course.id}` : `/courses/${course.id}`;

  return (
    <article
      className={cn(
        "flex flex-col justify-between rounded-2xl border border-border bg-card p-4 shadow-sm transition-all hover:shadow-md",
        className,
      )}
    >
      <div>
        <div
          className={cn(
            "relative aspect-[16/9] overflow-hidden rounded-xl bg-gradient-to-br px-4 pt-4 text-white",
            gradient,
          )}
        >
          <div className="hero-dots absolute inset-0 opacity-40" />
          <div className="absolute inset-0 bg-gradient-to-l from-black/20 via-transparent to-black/10" />
          <span className="absolute right-3 top-3 text-sm text-amber-300/70">✦</span>
          <span className="absolute bottom-3 left-3 text-xs text-white/40">✦</span>

          <div className="relative z-10 max-w-[60%] space-y-2 pb-4">
            <span className="inline-block rounded bg-[#F59E0B] px-2 py-0.5 text-[10px] font-extrabold text-[#0F172A]">
              {COURSE_TYPE_LABELS[course.course_type]}
            </span>
            <p aria-hidden="true" className="line-clamp-2 text-base font-black leading-snug sm:text-lg">
              {course.title}
            </p>
            <span className="inline-block rounded-full bg-black/45 px-2.5 py-0.5 text-xs font-bold text-amber-300">
              {price}
            </span>
            {enrolled ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500 px-2 py-0.5 text-[10px] font-extrabold text-white">
                <CheckCircle2 className="size-3" />
                مشترك
              </span>
            ) : null}
          </div>

          <span className="pointer-events-none absolute bottom-3 left-3 size-12 overflow-hidden rounded-full border-2 border-white/30 shadow-lg">
            <img
              src="/images/teacher/about.jpg"
              alt=""
              aria-hidden
              className="size-full object-cover object-top"
            />
          </span>
        </div>

        <div className="space-y-2 pt-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-base font-extrabold text-foreground">
              {course.title}
            </h3>
            <span className="shrink-0 text-sm font-extrabold text-primary-text">
              {GRADE_SHORT[course.grade_level]}
            </span>
          </div>
          <div className="text-xs font-bold text-emerald-700 dark:text-emerald-400">
            متاح الآن • دروس: {formatNumber(lessons)}
            {quizzes ? ` • كويزات: ${formatNumber(quizzes)}` : ""}
          </div>
          <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
            {course.description}
          </p>
        </div>
      </div>

      <div className="mt-4 space-y-2 border-t border-border pt-4">
        <Button variant="navy" asChild className="h-10 w-full text-xs">
          <Link to={startHref}>{enrolled ? "الدخول للكورس" : "تفاصيل الكورس"}</Link>
        </Button>
        {enrolled ? (
          <Button variant="gold" asChild className="h-10 w-full text-xs">
            <Link to={`/learn/${course.id}`}>كمّل التعلّم</Link>
          </Button>
        ) : course.is_free ? (
          <Button variant="gold" asChild className="h-10 w-full text-xs">
            <Link to={startHref}>ابدأ مجانًا</Link>
          </Button>
        ) : onRedeem ? (
          <Button variant="gold" onClick={onRedeem} className="h-10 w-full text-xs">
            الاشتراك في الكورس
          </Button>
        ) : (
          <Button variant="gold" asChild className="h-10 w-full text-xs">
            <Link to={`/courses/${course.id}`}>الاشتراك في الكورس</Link>
          </Button>
        )}
      </div>
    </article>
  );
}
