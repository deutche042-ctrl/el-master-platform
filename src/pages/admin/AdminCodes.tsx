import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Copy,
  Download,
  KeyRound,
  Layers,
  Loader2,
  PauseCircle,
  PlayCircle,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { AdminHeader, AdminStat } from "@/components/admin/AdminHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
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
import type { CodeScope, EnrollmentCode } from "@/types/database";
import { cn, downloadCsv, formatDate, formatNumber } from "@/lib/utils";

const ALL = "all";

const SCOPE_OPTIONS: Array<{ value: CodeScope; label: string; hint: string }> = [
  { value: "lesson", label: "حصة واحدة", hint: "يفتح درس/محاضرة بعينها داخل كورس" },
  { value: "course", label: "كورس كامل", hint: "يفتح كورس واحد بكل دروسه" },
  { value: "term", label: "ترم كامل", hint: "يفتح كل كورسات ترم معين لصف" },
  { value: "grade", label: "سنة دراسية", hint: "يفتح كل كورسات الصف بالكامل" },
];

const SCOPE_LABELS: Record<CodeScope, string> = {
  lesson: "حصة",
  course: "كورس",
  term: "ترم",
  grade: "سنة دراسية",
};

export function AdminCodes() {
  const queryClient = useQueryClient();
  const [scope, setScope] = useState<CodeScope>("course");
  const [courseId, setCourseId] = useState("");
  const [lessonCourseId, setLessonCourseId] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [grade, setGrade] = useState("1");
  const [term, setTerm] = useState("1");
  const [quantity, setQuantity] = useState("50");
  const [expiresAt, setExpiresAt] = useState("");
  const [generated, setGenerated] = useState<EnrollmentCode[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<
    "all" | "available" | "used" | "disabled" | "expired"
  >("all");
  const [scopeFilter, setScopeFilter] = useState<CodeScope | "all">("all");
  const [page, setPage] = useState(1);
  const deferredSearch = useDeferredValue(search);
  const [deleteTarget, setDeleteTarget] = useState<EnrollmentCode | null>(null);

  const {
    data: codePage,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useQuery({
    queryKey: [
      ...queryKeys.adminCodes,
      deferredSearch,
      status,
      scopeFilter,
      page,
    ],
    queryFn: () =>
      data.adminListCodes({
        search: deferredSearch,
        status,
        scope: scopeFilter,
        page,
        pageSize: 50,
      }),
  });
  const codes = codePage?.items ?? [];
  const filtered = codes;
  const totalCodes = codePage?.total ?? 0;
  const pageSize = codePage?.pageSize ?? 50;

  const {
    data: codeSummary,
    isError: summaryError,
    refetch: refetchSummary,
  } = useQuery({
    queryKey: [...queryKeys.adminCodes, "summary"],
    queryFn: () => data.adminCodesSummary(),
  });

  const { data: courses = [] } = useQuery({
    queryKey: queryKeys.adminCourses,
    queryFn: () => data.adminListCourses(),
  });

  const { data: lessonModules = [] } = useQuery({
    queryKey: [...queryKeys.adminCourses, "content", lessonCourseId],
    queryFn: () => data.adminGetCourseContent(lessonCourseId),
    enabled: scope === "lesson" && Boolean(lessonCourseId),
  });

  useEffect(() => {
    if (!courseId && courses[0]) setCourseId(courses[0].id);
  }, [courses, courseId]);

  useEffect(() => {
    if (!lessonCourseId && courses[0]) setLessonCourseId(courses[0].id);
  }, [courses, lessonCourseId]);

  const lessonOptions = useMemo(
    () =>
      lessonModules.flatMap((module) =>
        module.lessons.map((lesson) => ({
          id: lesson.id,
          title: lesson.title,
          module: module.title,
        })),
      ),
    [lessonModules],
  );

  useEffect(() => {
    if (!lessonId && lessonOptions[0]) setLessonId(lessonOptions[0].id);
  }, [lessonOptions, lessonId]);

  const stats = codeSummary ?? {
    total: 0,
    used: 0,
    expired: 0,
    disabled: 0,
    available: 0,
  };

  useEffect(() => {
    if (isLoading || isFetching || isError || !codePage) return;
    const maxPage = Math.max(1, Math.ceil(totalCodes / pageSize));
    if (page > maxPage) setPage(maxPage);
  }, [codePage, isError, isFetching, isLoading, page, pageSize, totalCodes]);

  const targetReady =
    (scope === "course" && Boolean(courseId)) ||
    (scope === "lesson" && Boolean(lessonId)) ||
    (scope === "term" && Boolean(grade) && Boolean(term)) ||
    (scope === "grade" && Boolean(grade));

  const generate = useMutation({
    mutationFn: () =>
      data.adminGenerateCodes({
        scope,
        quantity: Number(quantity) || 0,
        batch_name: "",
        course_id: scope === "course" ? courseId : null,
        lesson_id: scope === "lesson" ? lessonId : null,
        grade_level: scope === "grade" || scope === "term" ? Number(grade) : null,
        term: scope === "term" ? Number(term) : null,
        expires_at: expiresAt ? new Date(expiresAt).toISOString() : null,
      }),
    onSuccess: (rows) => {
      setGenerated(rows);
      toast.success(`تم إنشاء ${rows.length} كود بنجاح`);
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminCodes });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر إنشاء الأكواد."),
  });

  const toggleActive = useMutation({
    mutationFn: (input: { codeId: string; active: boolean }) =>
      data.adminSetCodeActive(input.codeId, input.active),
    onSuccess: (_result, input) => {
      toast.success(input.active ? "تم تفعيل الكود" : "تم إيقاف الكود");
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminCodes });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر تحديث الكود."),
  });

  const removeCode = useMutation({
    mutationFn: (codeId: string) => data.adminDeleteCode(codeId),
    onSuccess: () => {
      toast.success("تم حذف الكود");
      setDeleteTarget(null);
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminCodes });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر حذف الكود."),
  });

  const copy = async (text: string, label = "تم النسخ") => {
    try {
      await navigator.clipboard.writeText(text);
      toast.success(label);
    } catch {
      toast.error("تعذّر النسخ من المتصفح.");
    }
  };

  const exportCodes = (
    rows: Array<EnrollmentCode & { target_label?: string; used_by_name?: string | null }>,
    filename: string,
  ) => {
    downloadCsv(filename, [
      ["الكود", "النطاق", "الهدف", "الحالة", "المستخدم", "تاريخ الإنشاء", "تاريخ الانتهاء"],
      ...rows.map((code) => [
        code.code,
        SCOPE_LABELS[code.scope],
        code.target_label ??
          (code.course_id
            ? (courses.find((course) => course.id === code.course_id)?.title ?? "—")
            : "—"),
        code.is_used
          ? "مستخدم"
          : !code.is_active
            ? "متوقف"
            : code.expires_at && new Date(code.expires_at) < new Date()
              ? "منتهي"
              : "متاح",
        code.used_by_name ?? "",
        formatDate(code.created_at),
        code.expires_at ? formatDate(code.expires_at) : "—",
      ]),
    ]);
  };

  const generatedTarget = (() => {
    if (!generated.length) return "";
    if (scope === "lesson")
      return lessonOptions.find((lesson) => lesson.id === lessonId)?.title ?? "";
    if (scope === "course")
      return courses.find((course) => course.id === courseId)?.title ?? "";
    const gradeName =
      grade === "1" ? "أولى ثانوي" : grade === "2" ? "تانية ثانوي" : "تالتة ثانوي";
    return scope === "term"
      ? `${gradeName} • الترم ${term === "2" ? "الثاني" : "الأول"}`
      : `${gradeName} • كل الترمين`;
  })();

  return (
    <div>
      <AdminHeader
        eyebrow="الوصول والاشتراكات"
        title="أكواد التفعيل"
        description="ولّد أكواد تفعيل لحصة واحدة، كورس كامل، ترم، أو سنة دراسية كاملة — ووقّف أي كود أو رجّعه شغال في ثانية."
        action={
          <Button
            variant="outline"
            onClick={() => exportCodes(filtered, `elmestar-codes-${Date.now()}.csv`)}
            disabled={!filtered.length}
          >
            <Download />
            تصدير الصفحة
          </Button>
        }
      />

      {summaryError ? (
        <div className="mb-3 flex items-center justify-between gap-3 rounded-xl border border-danger/20 bg-danger/5 px-4 py-3 text-xs text-danger">
          <span>تعذّر تحميل إحصاءات الأكواد.</span>
          <Button size="sm" variant="outline" onClick={() => void refetchSummary()}>
            إعادة المحاولة
          </Button>
        </div>
      ) : null}

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminStat
          label="إجمالي الأكواد"
          value={summaryError ? "—" : formatNumber(stats.total)}
          icon={KeyRound}
        />
        <AdminStat
          label="أكواد متاحة"
          value={summaryError ? "—" : formatNumber(stats.available)}
          icon={Sparkles}
          tone="success"
        />
        <AdminStat
          label="أكواد مستخدمة"
          value={summaryError ? "—" : formatNumber(stats.used)}
          icon={Copy}
          tone="gold"
        />
        <AdminStat
          label="متوقفة أو منتهية"
          value={
            summaryError ? "—" : formatNumber(stats.disabled + stats.expired)
          }
          icon={PauseCircle}
          tone="danger"
        />
      </div>

      <Card className="p-5">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold">توليد دفعة أكواد</h2>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              الكود بصيغة ENG-XXXX-XXXX ومش بيتكرر.
            </p>
          </div>
          <span className="grid size-9 place-items-center rounded-lg bg-primary-soft text-primary-text">
            <KeyRound className="size-4" />
          </span>
        </div>

        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
          {SCOPE_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setScope(option.value)}
              className={cn(
                "rounded-xl border p-2.5 text-start transition",
                scope === option.value
                  ? "border-primary bg-primary-soft/60"
                  : "border-border hover:border-primary/30",
              )}
            >
              <span className="flex items-center gap-1.5 text-xs font-bold">
                <Layers className="size-3.5" />
                {option.label}
              </span>
              <span className="mt-0.5 block text-[10px] leading-relaxed text-muted-foreground">
                {option.hint}
              </span>
            </button>
          ))}
        </div>

        <form
          className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5 lg:items-end"
          onSubmit={(event) => {
            event.preventDefault();
            if (!targetReady) return;
            generate.mutate();
          }}
        >
          {scope === "course" ? (
            <div className="space-y-1.5 sm:col-span-2">
              <Label>الكورس</Label>
              <Select value={courseId} onValueChange={setCourseId}>
                <SelectTrigger>
                  <SelectValue placeholder="اختر الكورس" />
                </SelectTrigger>
                <SelectContent>
                  {courses.map((course) => (
                    <SelectItem key={course.id} value={course.id}>
                      {course.title}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {scope === "lesson" ? (
            <>
              <div className="space-y-1.5">
                <Label>الكورس</Label>
                <Select
                  value={lessonCourseId}
                  onValueChange={(value) => {
                    setLessonCourseId(value);
                    setLessonId("");
                  }}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="اختر الكورس" />
                  </SelectTrigger>
                  <SelectContent>
                    {courses.map((course) => (
                      <SelectItem key={course.id} value={course.id}>
                        {course.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>الحصة / الدرس</Label>
                <Select value={lessonId} onValueChange={setLessonId}>
                  <SelectTrigger>
                    <SelectValue placeholder="اختر الدرس" />
                  </SelectTrigger>
                  <SelectContent>
                    {lessonOptions.map((lesson) => (
                      <SelectItem key={lesson.id} value={lesson.id}>
                        {lesson.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </>
          ) : null}

          {scope === "grade" || scope === "term" ? (
            <div className="space-y-1.5">
              <Label>الصف الدراسي</Label>
              <Select value={grade} onValueChange={setGrade}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">الصف الأول الثانوي</SelectItem>
                  <SelectItem value="2">الصف الثاني الثانوي</SelectItem>
                  <SelectItem value="3">الصف الثالث الثانوي</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {scope === "term" ? (
            <div className="space-y-1.5">
              <Label>الترم</Label>
              <Select value={term} onValueChange={setTerm}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="1">الترم الأول</SelectItem>
                  <SelectItem value="2">الترم الثاني</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}

          <div className="space-y-1.5">
            <Label htmlFor="quantity">العدد</Label>
            <Input
              id="quantity"
              type="number"
              min={1}
              max={500}
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="expires">تنتهي في</Label>
            <Input
              id="expires"
              type="date"
              dir="ltr"
              value={expiresAt}
              onChange={(event) => setExpiresAt(event.target.value)}
              className="font-en"
            />
          </div>
          <Button
            type="submit"
            disabled={!targetReady || generate.isPending || Number(quantity) < 1}
            className="sm:col-span-2 lg:col-span-1"
          >
            {generate.isPending ? <Loader2 className="animate-spin" /> : <KeyRound />}
            توليد
          </Button>
        </form>

        {generated.length ? (
          <div className="mt-4 rounded-xl border border-success/25 bg-success-soft/40 p-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-success-text">
                  تم إنشاء {generated.length} كود — جاهزة للتوزيع
                </p>
                <p className="mt-0.5 text-[10px] text-muted-foreground">
                  {SCOPE_LABELS[scope]} • {generatedTarget}
                </p>
              </div>
              <div className="flex gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    void copy(generated.map((code) => code.code).join("\n"), "تم نسخ كل الأكواد")
                  }
                >
                  <Copy />
                  نسخ الكل
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    exportCodes(
                      generated.map((row) => ({ ...row, target_label: generatedTarget })),
                      `elmestar-batch-${Date.now()}.csv`,
                    )
                  }
                >
                  <Download />
                  CSV
                </Button>
              </div>
            </div>
            <div className="mt-2 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
              {generated.map((code) => (
                <span
                  key={code.id}
                  className="rounded-md border border-success/20 bg-card px-2 py-1 font-en text-[10px] font-bold tracking-wider"
                >
                  {code.code}
                </span>
              ))}
            </div>
          </div>
        ) : null}
      </Card>

      {totalCodes > pageSize ? (
        <div className="mt-5 flex items-center justify-between rounded-xl border border-border bg-card px-4 py-3">
          <p className="text-[10px] text-muted-foreground">
            صفحة {page} من {Math.max(1, Math.ceil(totalCodes / pageSize))}
          </p>
          <div className="flex gap-2">
            <Button
              size="sm"
              variant="outline"
              disabled={page <= 1 || isLoading}
              onClick={() => setPage((value) => Math.max(1, value - 1))}
            >
              السابق
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={page * pageSize >= totalCodes || isLoading}
              onClick={() => setPage((value) => value + 1)}
            >
              التالي
            </Button>
          </div>
        </div>
      ) : null}

      <Card className="mt-5 overflow-hidden p-0">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-bold">كل الأكواد</h2>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              {totalCodes} كود مطابق للفلاتر
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative">
              <Search className="pointer-events-none absolute end-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="ابحث بالكود..."
                aria-label="ابحث عن كود"
                className="h-9 w-full pe-9 sm:w-56"
              />
            </div>
            <Select
              value={status}
              onValueChange={(value) => {
                setStatus(value as typeof status);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full text-xs sm:w-36" aria-label="فلتر حالة الكود">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>كل الحالات</SelectItem>
                <SelectItem value="available">متاح</SelectItem>
                <SelectItem value="used">مستخدم</SelectItem>
                <SelectItem value="disabled">متوقف</SelectItem>
                <SelectItem value="expired">منتهي</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={scopeFilter}
              onValueChange={(value) => {
                setScopeFilter(value as typeof scopeFilter);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full text-xs sm:w-36" aria-label="فلتر نطاق الكود">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL}>كل النطاقات</SelectItem>
                {SCOPE_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 6 }).map((_, index) => (
              <Skeleton key={index} className="h-9 w-full" />
            ))}
          </div>
        ) : isError ? (
          <EmptyState
            className="m-4 border-0"
            icon={Search}
            title="تعذّر تحميل الأكواد"
            description="حصلت مشكلة في الاتصال. جرّب إعادة تحميل الصفحة."
            action={<Button onClick={() => void refetch()}>إعادة المحاولة</Button>}
          />
        ) : filtered.length === 0 ? (
          <EmptyState
            className="m-4 border-0"
            icon={KeyRound}
            title="مفيش أكواد مطابقة"
            description="جرّب تغيّر الفلاتر، أو ولّد أكواد جديدة من فوق."
          />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[900px] border-collapse text-xs">
                <thead>
                  <tr className="bg-muted/50 text-start text-[10px] uppercase tracking-wider text-muted-foreground">
                    <th className="px-4 py-2.5 text-start font-semibold">الكود</th>
                    <th className="px-3 py-2.5 text-start font-semibold">النطاق</th>
                    <th className="px-3 py-2.5 text-start font-semibold">الحالة</th>
                    <th className="px-3 py-2.5 text-start font-semibold">المستخدم</th>
                    <th className="px-3 py-2.5 text-start font-semibold">الإنشاء</th>
                    <th className="px-3 py-2.5 text-start font-semibold">الانتهاء</th>
                    <th className="px-3 py-2.5" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filtered.map((code) => {
                    const expired =
                      !code.is_used &&
                      code.is_active &&
                      code.expires_at &&
                      new Date(code.expires_at) < new Date();
                    return (
                      <tr key={code.id} className="transition hover:bg-muted/30">
                        <td className="px-4 py-2.5">
                          <div className="flex items-center gap-1.5">
                            <span className="font-en text-[11px] font-bold tracking-wider">
                              {code.code}
                            </span>
                            <button
                              className="rounded-lg p-1.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                              onClick={() => void copy(code.code)}
                              aria-label="نسخ الكود"
                            >
                              <Copy className="size-3.5" />
                            </button>
                          </div>
                        </td>
                        <td className="max-w-56 px-3 py-2.5">
                          <p className="truncate font-medium">{code.target_label}</p>
                          <p className="mt-0.5 text-[10px] text-muted-foreground">
                            {SCOPE_LABELS[code.scope]}
                          </p>
                        </td>
                        <td className="px-3 py-2.5">
                          {code.is_used ? (
                            <Badge variant="secondary">مستخدم</Badge>
                          ) : !code.is_active ? (
                            <Badge variant="gold">متوقف</Badge>
                          ) : expired ? (
                            <Badge variant="danger">منتهي</Badge>
                          ) : (
                            <Badge variant="success">متاح</Badge>
                          )}
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">
                          {code.used_by_name || "—"}
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">
                          {formatDate(code.created_at)}
                        </td>
                        <td
                          className={cn(
                            "px-3 py-2.5 text-muted-foreground",
                            expired && "text-danger",
                          )}
                        >
                          {code.expires_at ? formatDate(code.expires_at) : "—"}
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-1">
                            {!code.is_used ? (
                              <button
                                className={cn(
                                  "rounded-lg p-1.5 transition",
                                  code.is_active
                                    ? "text-success-text hover:bg-success-soft"
                                    : "text-muted-foreground hover:bg-muted hover:text-foreground",
                                )}
                                onClick={() =>
                                  toggleActive.mutate({
                                    codeId: code.id,
                                    active: !code.is_active,
                                  })
                                }
                                aria-label={code.is_active ? "إيقاف الكود" : "تفعيل الكود"}
                                title={code.is_active ? "إيقاف الكود" : "تفعيل الكود"}
                              >
                                {code.is_active ? (
                                  <PauseCircle className="size-4" />
                                ) : (
                                  <PlayCircle className="size-4" />
                                )}
                              </button>
                            ) : null}
                            <button
                              className="rounded-lg p-1.5 text-muted-foreground transition hover:bg-danger/10 hover:text-danger"
                              onClick={() => setDeleteTarget(code)}
                              aria-label="حذف الكود"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="حذف كود التفعيل؟"
        description={
          deleteTarget
            ? `هيتم حذف الكود ${deleteTarget.code} نهائيًا. الإجراء ده مش هيأثر على اشتراك طالب مفعّل بالفعل، لكنه مش قابل للتراجع.`
            : ""
        }
        confirmLabel="حذف الكود"
        pending={removeCode.isPending}
        onConfirm={() => deleteTarget && removeCode.mutate(deleteTarget.id)}
      />
    </div>
  );
}
