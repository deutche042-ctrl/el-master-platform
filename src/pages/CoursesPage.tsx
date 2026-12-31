import { useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  BookOpen,
  GraduationCap,
  KeyRound,
  MessageCircle,
  Search,
  SlidersHorizontal,
  Sparkles,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/common/EmptyState";
import { Reveal } from "@/components/common/SectionHeading";
import type { Course } from "@/types/database";
import { CourseCard } from "@/components/courses/CourseCard";
import { RedeemCodeModal } from "@/components/modals/RedeemCodeModal";
import { useAuth } from "@/hooks/useAuth";
import { useCourseStats, useCourses, useMyEnrollments } from "@/hooks/useCourses";
import { SUPPORT_WHATSAPP } from "@/lib/supabase";
import {
  COURSE_TYPE_LABELS,
  GRADE_LABELS,
  cn,
  formatNumber,
  whatsappUrl,
} from "@/lib/utils";

const ALL = "all";

export function CoursesPage() {
  const { user } = useAuth();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    data: courses = [],
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useCourses();
  const { data: stats = [] } = useCourseStats();
  const { data: enrollments = [] } = useMyEnrollments(user?.id);
  const [query, setQuery] = useState("");
  const [freeOnly, setFreeOnly] = useState(false);
  const [redeemOpen, setRedeemOpen] = useState(false);
  const [redeemCourse, setRedeemCourse] = useState<Course | null>(null);

  const rawGrade = Number(searchParams.get("grade") ?? 0);
  const grade = [1, 2, 3].includes(rawGrade) ? rawGrade : 0;
  const rawType = searchParams.get("type") ?? ALL;
  const type =
    rawType === ALL || rawType in COURSE_TYPE_LABELS ? rawType : ALL;

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === ALL) next.delete(key);
    else next.set(key, value);
    setSearchParams(next, { replace: true });
  };

  const statsMap = useMemo(
    () => new Map(stats.map((stat) => [stat.course_id, stat])),
    [stats],
  );
  const enrolledIds = useMemo(
    () => new Set(enrollments.map((row) => row.course_id)),
    [enrollments],
  );

  const filtered = useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return courses.filter((course) => {
      if (grade && course.grade_level !== grade) return false;
      if (type !== ALL && course.course_type !== type) return false;
      if (freeOnly && !course.is_free) return false;
      if (
        normalized &&
        !`${course.title} ${course.description ?? ""} ${COURSE_TYPE_LABELS[course.course_type]}`
          .toLowerCase()
          .includes(normalized)
      )
        return false;
      return true;
    });
  }, [courses, grade, type, freeOnly, query]);

  const hasFilters = Boolean(query || grade || type !== ALL || freeOnly);

  const resetFilters = () => {
    setQuery("");
    setFreeOnly(false);
    setSearchParams({}, { replace: true });
  };

  return (
    <div>
      <section className="relative overflow-hidden mesh-bg">
        <div className="absolute inset-0 grid-pattern" />
        <div className="container-page relative py-12 sm:py-16">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-primary/20 bg-primary-soft px-3 py-1 text-xs font-semibold text-primary-text">
              <BookOpen className="size-3" />
              مكتبة الكورسات
            </span>
            <h1 className="mt-4 text-balance text-3xl font-extrabold tracking-tight sm:text-4xl">
              اختار كورسك، وابدأ من{" "}
              <span className="text-gradient">النقطة الصح</span>.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-relaxed text-muted-foreground sm:text-base">
              كورسات مرتبة حسب الصف والوحدة، بشرح كامل وملخصات وكويزات. فلتر براحتك،
              وشوف الكورس المناسب لمستواك.
            </p>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-2 text-xs">
            {([0, 1, 2, 3] as const).map((level) => (
              <button
                key={level}
                type="button"
                aria-pressed={grade === level}
                onClick={() => setParam("grade", level ? String(level) : ALL)}
                className={cn(
                  "inline-flex min-h-11 items-center rounded-full border px-3.5 py-1.5 font-medium transition",
                  grade === level
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-border bg-card text-muted-foreground hover:border-border-strong hover:text-foreground",
                )}
              >
                {level === 0 ? "كل الصفوف" : GRADE_LABELS[level]}
              </button>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page py-8 sm:py-10" aria-labelledby="course-results-heading">
        <h2 id="course-results-heading" className="sr-only">
          نتائج الكورسات
        </h2>
        <div className="rounded-2xl border border-border bg-card p-4 shadow-soft sm:p-5">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1.4fr_1fr_auto] lg:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="course-search">ابحث عن كورس</Label>
              <div className="relative">
                <Search className="pointer-events-none absolute end-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="course-search"
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  placeholder="مثال: Present Perfect أو تانية ثانوي..."
                  className="pe-10"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="course-type">نوع الكورس</Label>
              <Select value={type} onValueChange={(value) => setParam("type", value)}>
                <SelectTrigger id="course-type">
                  <SelectValue placeholder="كل الأنواع" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>كل الأنواع</SelectItem>
                  {Object.entries(COURSE_TYPE_LABELS).map(([value, label]) => (
                    <SelectItem key={value} value={value}>
                      {label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="flex h-11 items-center justify-between gap-3 rounded-xl border border-border px-3.5 lg:justify-start">
              <div className="flex items-center gap-2">
                <Switch id="free-only" checked={freeOnly} onCheckedChange={setFreeOnly} />
                <Label htmlFor="free-only" className="cursor-pointer whitespace-nowrap text-xs">
                  المجاني فقط
                </Label>
              </div>
              {hasFilters ? (
                <button
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
                >
                  <X className="size-3" />
                  مسح
                </button>
              ) : null}
            </div>
          </div>
        </div>

        <div className="mt-6 flex items-center justify-between">
          <p className="text-xs text-muted-foreground">
            <span className="font-en font-bold text-foreground">
              {isFetching && courses.length === 0 ? "…" : formatNumber(filtered.length)}
            </span>{" "}
            كورس متاح
            {grade ? ` لـ${GRADE_LABELS[grade]}` : ""}
          </p>
          <span className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:inline-flex">
            <SlidersHorizontal className="size-3" />
            الفلاتر بتحدّث النتائج فورًا
          </span>
        </div>

        {isLoading ? (
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, index) => (
              <div
                key={index}
                className="h-80 animate-pulse rounded-2xl border border-border bg-card/60"
              />
            ))}
          </div>
        ) : isError ? (
          <EmptyState
            className="mt-6"
            icon={SlidersHorizontal}
            title="تعذّر تحميل الكورسات"
            description="حصلت مشكلة في الاتصال. جرّب تاني بعد لحظات."
            action={<Button onClick={() => void refetch()}>إعادة المحاولة</Button>}
          />
        ) : filtered.length === 0 ? (
          hasFilters ? (
            <EmptyState
              className="mt-6"
              icon={Search}
              title="مفيش كورس مطابق للفلاتر دي"
              description="جرّب تغيّر الصف أو نوع الكورس، أو ابحث بكلمة أبسط."
              action={<Button onClick={resetFilters}>إعادة ضبط الفلاتر</Button>}
            />
          ) : (
            <EmptyState
              className="mt-6"
              icon={BookOpen}
              title="تعذّر عرض الكورسات دلوقتي"
              description="الكورسات موجودة لكن الصفحة محتاجة تحديث. جرّب تحميلها تاني."
              action={<Button onClick={() => void refetch()}>تحميل الكورسات</Button>}
            />
          )
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((course, index) => (
              <Reveal key={course.id} delay={Math.min(index, 6) * 0.04}>
                <CourseCard
                  course={course}
                  stat={statsMap.get(course.id)}
                  enrolled={enrolledIds.has(course.id)}
                  onRedeem={() => {
                    setRedeemCourse(course);
                    setRedeemOpen(true);
                  }}
                  className="h-full"
                />
              </Reveal>
            ))}
          </div>
        )}

        <div className="mt-10 flex flex-col items-start justify-between gap-4 rounded-2xl border border-border bg-gradient-to-l from-primary-soft via-card to-card p-5 sm:flex-row sm:items-center sm:p-6">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-primary text-primary-foreground">
              <KeyRound className="size-5" />
            </span>
            <div>
              <p className="text-sm font-bold">محتاج كود اشتراك في كورس معيّن؟</p>
              <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
                ابعتلنا اسم الكورس على واتساب، وهنبعتلك كود التفعيل وطريقة استخدامه.
              </p>
            </div>
          </div>
          <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row">
            <Button
              variant="outline"
              className="min-h-11 flex-1 sm:flex-none"
              onClick={() => {
                setRedeemCourse(null);
                setRedeemOpen(true);
              }}
            >
              <KeyRound />
              عندي كود
            </Button>
            <Button variant="gold" className="min-h-11 flex-1 sm:flex-none" asChild>
              <a
                href={whatsappUrl(SUPPORT_WHATSAPP, "السلام عليكم، محتاج كود اشتراك")}
                target="_blank"
                rel="noreferrer"
              >
                <MessageCircle />
                اطلب كود
              </a>
            </Button>
          </div>
        </div>

        <div className="mt-10 flex items-center gap-2 text-xs text-muted-foreground">
          <Sparkles className="size-3.5 text-gold-text" />
          كل كورس فيه دروس معاينة مجانية قبل الاشتراك — جرّب قبل ما تقرر.
          {user ? (
            <Link to="/dashboard" className="ms-auto inline-flex items-center gap-1 font-semibold text-primary-text">
              <GraduationCap className="size-3.5" />
              روح للوحتي
            </Link>
          ) : null}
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
