import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { BookOpen, ChevronLeft, Headphones } from "lucide-react";
import { CourseCard } from "@/components/courses/CourseCard";
import { Reveal } from "@/components/common/SectionHeading";
import { RedeemCodeModal } from "@/components/modals/RedeemCodeModal";
import { useAuth } from "@/hooks/useAuth";
import { useCourseStats, useCourses, useMyEnrollments } from "@/hooks/useCourses";
import type { Course, GradeLevel } from "@/types/database";
import { cn } from "@/lib/utils";

type CourseFilter = 0 | 1 | 2 | 3;

const filters: Array<{ value: CourseFilter; label: string }> = [
  { value: 0, label: "الكل" },
  { value: 1, label: "١ ث" },
  { value: 2, label: "٢ ث" },
  { value: 3, label: "٣ ث" },
];

const gradeCards = [
  {
    grade: 1 as GradeLevel,
    title: (
      <>
        الصف الأول <br /> الثانوي
      </>
    ),
    numeral: "١",
    className:
      "bg-[#F59E0B] hover:bg-[#D97706] text-[#0F172A]",
    ctaClass: "border-[#0F172A]/40",
  },
  {
    grade: 2 as GradeLevel,
    title: (
      <>
        الصف الثاني <br /> الثانوي
      </>
    ),
    numeral: "٢",
    className: "bg-white text-[#0F172A] dark:bg-slate-800 dark:text-white",
    ctaClass: "border-[#0F172A]/30 dark:border-white/30",
  },
  {
    grade: 3 as GradeLevel,
    title: (
      <>
        الصف الثالث <br /> الثانوي
      </>
    ),
    numeral: "٣",
    className: "bg-[#BE123C] hover:bg-[#9F1239] text-white",
    ctaClass: "border-white/40",
  },
];

export function HomePage() {
  const { user } = useAuth();
  const { data: courses = [], isLoading } = useCourses();
  const { data: stats = [] } = useCourseStats();
  const { data: enrollments = [] } = useMyEnrollments(user?.id);
  const [gradeFilter, setGradeFilter] = useState<CourseFilter>(0);
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [redeemCourse, setRedeemCourse] = useState<Course | null>(null);
  const heroSlides = [
    "/images/teacher/cutout/hero.webp",
    "/images/teacher/cutout/hero-alt.webp",
  ] as const;
  const [heroIndex, setHeroIndex] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timer = window.setInterval(
      () => setHeroIndex((index) => (index + 1) % heroSlides.length),
      6500,
    );
    return () => window.clearInterval(timer);
  }, [heroSlides.length]);

  const statsMap = useMemo(
    () => new Map(stats.map((stat) => [stat.course_id, stat])),
    [stats],
  );
  const enrolledIds = useMemo(
    () => new Set(enrollments.map((row) => row.course_id)),
    [enrollments],
  );

  const featured = useMemo(() => {
    const sorted = [...courses].sort((a, b) => a.sort_order - b.sort_order);
    if (!gradeFilter) return sorted.slice(0, 6);
    return sorted.filter((course) => course.grade_level === gradeFilter).slice(0, 3);
  }, [courses, gradeFilter]);

  const openRedeem = (course: Course) => {
    setRedeemCourse(course);
    setRedeemOpen(true);
  };

  return (
    <div>
      {/* ================= HERO ================= */}
      <section className="hero-bg relative overflow-hidden text-white">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_50%_45%,rgba(190,18,60,0.18),transparent_55%)]" />

        <div className="relative z-20 mx-auto grid max-w-7xl grid-cols-1 items-center gap-6 px-4 pb-0 pt-24 sm:px-6 sm:pt-28 lg:grid-cols-12 lg:pt-32">
          {/* Right: headline + CTA */}
          <div className="space-y-5 pb-8 text-right lg:col-span-5 lg:pb-20">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-bold text-amber-300">
              <span className="size-2 rounded-full bg-amber-400" />
              <span>مستر الإنجليزي • دفعة 2027</span>
            </div>

            <h1 className="blaka-regular text-balance text-3xl leading-[1.55] sm:text-4xl lg:text-[2.65rem]">
              أتقن الإنجليزية مع{" "}
              <span className="text-[#F59E0B]">المستر</span>
              <br />
              طريقك الأضمن للدرجة النهائية
            </h1>

            <p className="max-w-md text-sm leading-relaxed text-slate-300 sm:text-base">
              تجربة تعليمية متكاملة تجمع بين شرح القواعد، حل الكتب الخارجية،
              وامتحانات تفاعلية بعد كل درس.
            </p>

            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                to={user ? "/dashboard" : "/auth?mode=register"}
                className="rounded-xl bg-[#F59E0B] px-6 py-3 text-sm font-black text-[#0F172A] shadow-lg transition-colors hover:bg-[#D97706]"
              >
                سجل وخد أول خطوة
              </Link>
              <a
                href="#courses-section"
                className="rounded-xl border border-white/25 px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-white/10"
              >
                شوف الكورسات
              </a>
            </div>
          </div>

          {/* Center: teacher portrait */}
          <div className="relative flex justify-center self-end lg:col-span-4">
            <div className="relative -mb-6 w-80 sm:-mb-8 sm:w-96 lg:w-[420px]">
              <div className="pointer-events-none absolute left-1/2 top-10 size-60 -translate-x-1/2 rounded-full bg-[#BE123C]/45 blur-3xl" />
              <div className="relative z-10 w-full">
                <img
                  src={heroSlides[0]}
                  width={717}
                  height={960}
                  alt={heroIndex === 0 ? "مستر اللغة الإنجليزية" : ""}
                  aria-hidden={heroIndex !== 0}
                  fetchPriority="high"
                  className={cn(
                    "h-auto w-full select-none object-contain drop-shadow-[0_30px_60px_rgba(0,0,0,0.6)] transition-all duration-[1100ms] ease-out",
                    heroIndex === 0 ? "scale-100 opacity-100" : "scale-[1.02] opacity-0",
                  )}
                />
                <img
                  src={heroSlides[1]}
                  width={717}
                  height={960}
                  alt={heroIndex === 1 ? "مستر اللغة الإنجليزية" : ""}
                  aria-hidden={heroIndex !== 1}
                  className={cn(
                    "absolute inset-0 h-full w-full select-none object-contain drop-shadow-[0_30px_60px_rgba(0,0,0,0.6)] transition-all duration-[1100ms] ease-out",
                    heroIndex === 1 ? "scale-100 opacity-100" : "scale-[1.02] opacity-0",
                  )}
                />
              </div>
            </div>
          </div>

          {/* Left: bio */}
          <div className="space-y-2 pb-12 text-right lg:col-span-3 lg:pb-24">
            <div className="flex items-center gap-2.5">
              <img
                src="/images/teacher/cutout/auth-avatar.webp"
                alt="المستر"
                loading="lazy"
                className="size-9 rounded-full border border-white/25 object-contain"
              />
              <p className="text-base font-extrabold text-white">منصة المستر:</p>
            </div>
            <p className="text-xs leading-relaxed text-slate-300 sm:text-sm">
              منصة متكاملة مصممة لطلاب الثانوية العامة في مادة اللغة الإنجليزية.
              شرح مبسط لكل وحدة، حل بنوك أسئلة ضخمة، وتدريب عملي على القطعة
              والترجمة والمقال.
            </p>
          </div>
        </div>

        {/* Curved white arch */}
        <div className="pointer-events-none relative z-10 -mt-8 overflow-hidden leading-none sm:-mt-12">
          <svg
            viewBox="0 0 1440 90"
            preserveAspectRatio="none"
            className="h-12 w-full fill-[var(--hero-arch)] sm:h-16"
            aria-hidden
          >
            <path d="M0,90 C380,0 1060,0 1440,90 L1440,90 L0,90 Z" />
          </svg>
        </div>
      </section>

      {/* ================= FEATURED COURSES ================= */}
      <section id="courses-section" className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6">
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-2xl font-black text-foreground sm:text-3xl">
              الكورسات المُقترحة
            </h2>
            <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
              اختر الصف الدراسي أو تصفح جميع الكورسات المتاحة
            </p>
          </div>

          <div className="flex w-fit items-center gap-1.5 rounded-xl border border-border bg-card p-1">
            {filters.map((item) => (
              <button
                key={item.value}
                type="button"
                onClick={() => setGradeFilter(item.value)}
                aria-pressed={gradeFilter === item.value}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-lg px-3.5 py-1.5 text-xs transition-colors",
                  gradeFilter === item.value
                    ? "bg-[#BE123C] font-extrabold text-white"
                    : "font-bold text-muted-foreground hover:text-foreground",
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 3 }).map((_, index) => (
              <div
                key={index}
                className="h-[430px] animate-pulse rounded-2xl border border-border bg-card/60"
              />
            ))}
          </div>
        ) : featured.length ? (
          <>
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
              {featured.map((course, index) => (
                <Reveal
                  key={course.id}
                  delay={Math.min(index, 5) * 0.06}
                  className={cn(index > 2 && "hidden sm:block")}
                >
                  <CourseCard
                    course={course}
                    stat={statsMap.get(course.id)}
                    enrolled={enrolledIds.has(course.id)}
                    onRedeem={() => openRedeem(course)}
                    className="h-full"
                  />
                </Reveal>
              ))}
            </div>
            <div className="mt-5 text-center sm:hidden">
              <Link
                to="/courses"
                className="inline-flex min-h-11 items-center gap-1 px-2 text-xs font-bold text-[#BE123C] transition-colors hover:text-[#9F1239]"
              >
                عرض كل الكورسات
                <ChevronLeft className="size-3.5" />
              </Link>
            </div>
          </>
        ) : (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <BookOpen className="mx-auto size-8 text-muted-foreground" />
            <p className="mt-3 text-sm font-bold">كورسات الصف ده بتتجهّز حاليًا</p>
            <p className="mt-1 text-xs text-muted-foreground">
              جرّب صفًا آخر أو تصفح كل الكورسات.
            </p>
          </div>
        )}
      </section>

      {/* ================= WHY US (BENTO) ================= */}
      <section className="mx-auto w-full max-w-7xl px-4 py-10 sm:px-6">
        <div className="mb-8">
          <h2 className="text-2xl font-black text-foreground sm:text-3xl">
            ليه تدرس معانا؟
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="flex min-h-[220px] flex-col justify-between rounded-2xl bg-[#BE123C] p-6 text-white shadow-sm md:col-span-3">
            <div className="text-left font-en text-3xl font-black opacity-90">1</div>
            <div>
              <h3 className="text-lg font-extrabold leading-snug">
                فيديوهات شرح تفصيلي
              </h3>
              <p className="mt-1 text-xs text-rose-100">
                لكل درس بأسلوب سهل وممتع
              </p>
            </div>
          </div>

          <div className="flex min-h-[220px] flex-col justify-between rounded-2xl bg-[#0F172A] p-6 text-white shadow-sm dark:bg-slate-800 md:col-span-3">
            <div className="text-left font-en text-3xl font-black opacity-90">2</div>
            <div>
              <h3 className="text-lg font-extrabold leading-snug">حل بنوك أسئلة</h3>
              <p className="mt-1 text-xs text-slate-300">
                تدريبات ومستويات عليا خطوة بخطوة
              </p>
            </div>
          </div>

          <div className="flex min-h-[220px] flex-col items-center justify-between gap-4 rounded-2xl border border-rose-200/70 bg-[#FFF1F2] p-5 dark:border-slate-700 dark:bg-[#1E293B] sm:flex-row md:col-span-6">
            <img
              src="/images/bento_quiz_illustration.webp"
              alt="امتحانات تفاعلية"
              loading="lazy"
              className="h-40 w-48 shrink-0 rounded-xl object-cover sm:w-52"
            />
            <div className="flex h-full w-full flex-1 flex-col justify-between">
              <div className="text-left font-en text-3xl font-black text-[#0F172A] dark:text-white">
                3
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-[#0F172A] dark:text-white">
                  امتحانات تفاعلية بعد كل درس
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  علشان تقيس مستواك مع تفسير كل إجابة
                </p>
              </div>
            </div>
          </div>

          <div className="flex min-h-[220px] flex-col items-center justify-between gap-4 rounded-2xl border border-border bg-white p-5 dark:bg-[#1E293B] sm:flex-row md:col-span-6">
            <img
              src="/images/bento_progress_illustration.webp"
              alt="تقارير أداء"
              loading="lazy"
              className="h-40 w-48 shrink-0 rounded-xl object-cover sm:w-52"
            />
            <div className="flex h-full w-full flex-1 flex-col justify-between">
              <div className="text-left font-en text-3xl font-black text-[#0F172A] dark:text-white">
                4
              </div>
              <div>
                <h3 className="text-lg font-extrabold text-[#0F172A] dark:text-white">
                  تقارير أداء دورية
                </h3>
                <p className="mt-1 text-xs text-slate-600 dark:text-slate-300">
                  تساعدك تتابع تطورك ونسبة إنجازك
                </p>
              </div>
            </div>
          </div>

          <div className="flex min-h-[220px] flex-col justify-between rounded-2xl bg-[#1E293B] p-6 text-white shadow-sm md:col-span-3">
            <div className="text-left font-en text-3xl font-black text-amber-400">5</div>
            <div>
              <h3 className="text-lg font-extrabold leading-snug">
                نظام جوائز وتكريمات
              </h3>
              <p className="mt-1 text-xs text-slate-300">
                للمجتهدين والأوائل في الامتحانات
              </p>
            </div>
          </div>

          <div className="flex min-h-[220px] flex-col justify-between rounded-2xl border border-amber-300/60 bg-[#FEF3C7] p-6 text-[#0F172A] dark:border-amber-800 dark:bg-amber-950/50 dark:text-white md:col-span-3">
            <div className="flex items-center justify-between">
              <Headphones className="size-8 text-[#D97706]" />
              <span className="font-en text-3xl font-black">6</span>
            </div>
            <div>
              <h3 className="text-lg font-extrabold leading-snug">
                دعم فني وتعليمي مستمر
              </h3>
              <p className="mt-1 text-xs text-slate-700 dark:text-amber-200/80">
                لو محتاج تسأل أو مش فاهم حاجة
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ================= ALL ACADEMIC YEARS ================= */}
      <section className="relative mt-20">
        <div className="relative z-20 mx-auto flex max-w-7xl flex-col items-center justify-between gap-4 px-4 pb-8 sm:px-6 md:flex-row">
          <h2 className="text-2xl font-black text-foreground sm:text-4xl">
            كل السنين الدراسية؟
          </h2>
          <h2 className="text-2xl font-black text-[#BE123C] sm:text-4xl">
            لطلاب الثانوية العامة
          </h2>
        </div>

        <div className="relative mt-28 bg-[#0F172A] px-4 pb-12 pt-44 sm:mt-32 sm:px-6 sm:pt-52">
          <img
            src="/images/teacher/cutout/years.webp"
            alt="المستر"
            loading="lazy"
            className="pointer-events-none absolute -top-36 left-1/2 z-0 h-auto w-60 -translate-x-1/2 select-none object-contain drop-shadow-[0_30px_60px_rgba(0,0,0,0.6)] sm:-top-44 sm:w-72"
          />

          <div className="relative z-10 mx-auto grid max-w-6xl grid-cols-1 gap-5 md:grid-cols-3">
            {gradeCards.map((card) => (
              <Link
                key={card.grade}
                to={`/courses?grade=${card.grade}`}
                className={cn(
                  "group relative overflow-hidden rounded-2xl p-7 text-right shadow-xl transition-transform hover:-translate-y-1",
                  card.className,
                )}
              >
                <span className="absolute bottom-2 left-4 select-none text-8xl font-black opacity-15">
                  {card.numeral}
                </span>
                <h3 className="mb-6 text-2xl font-black leading-snug">
                  {card.title}
                </h3>
                <div
                  className={cn(
                    "inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-xs font-extrabold",
                    card.ctaClass,
                  )}
                >
                  <span>الدخول لجميع الكورسات</span>
                  <ChevronLeft className="size-4 transition-transform group-hover:-translate-x-0.5" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <RedeemCodeModal
        open={redeemOpen}
        onOpenChange={setRedeemOpen}
        course={redeemCourse}
      />
    </div>
  );
}
