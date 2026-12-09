import { useDeferredValue, useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  Clock3,
  Copy,
  Download,
  GraduationCap,
  KeyRound,
  Layers,
  Loader2,
  LogOut,
  MessageCircle,
  Phone,
  Save,
  Search,
  ShieldCheck,
  ShieldOff,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AdminHeader, AdminStat } from "@/components/admin/AdminHeader";
import { EmptyState } from "@/components/common/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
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
import { Switch } from "@/components/ui/switch";
import { queryKeys } from "@/hooks/useCourses";
import { data } from "@/lib/data";
import type { AccountStatus, Course, GradeLevel, StudentSummary } from "@/types/database";
import {
  COURSE_TYPE_LABELS,
  GRADE_LABELS,
  GRADE_SHORT,
  cn,
  downloadCsv,
  formatDate,
  formatNumber,
  initials,
  normalizePhone,
  percent,
  whatsappUrl,
} from "@/lib/utils";
import { trackEvent } from "@/lib/analytics";

type GradeFilter = "all" | "1" | "2" | "3";
type StatusFilter = "all" | AccountStatus;

function StatusPill({ status }: { status: AccountStatus }) {
  const tone =
    status === "active"
      ? "bg-success-soft text-success-text"
      : status === "pending"
        ? "bg-gold-soft text-gold-text"
        : "bg-danger/10 text-danger";
  const dot =
    status === "active" ? "bg-success" : status === "pending" ? "bg-gold" : "bg-danger";
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold",
        tone,
      )}
    >
      <span className={cn("size-1.5 rounded-full", dot)} />
      {status === "active" ? "نشط" : status === "pending" ? "قيد المراجعة" : "موقوف"}
    </span>
  );
}

export function AdminStudents() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [gradeFilter, setGradeFilter] = useState<GradeFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [page, setPage] = useState(1);
  const deferredSearch = useDeferredValue(search);

  const { data: studentsAll = [], isLoading: allStudentsLoading } = useQuery({
    queryKey: queryKeys.adminStudents,
    queryFn: () => data.adminListStudents(),
  });

  const {
    data: studentsPage,
    isLoading: studentsPageLoading,
  } = useQuery({
    queryKey: [
      "admin-students-page",
      deferredSearch,
      gradeFilter,
      statusFilter,
      page,
    ],
    queryFn: () =>
      data.adminSearchStudents({
        search: deferredSearch,
        grade: gradeFilter === "all" ? null : Number(gradeFilter),
        status: statusFilter === "all" ? null : statusFilter,
        page,
        pageSize: 12,
      }),
  });

  const students = studentsPage?.items ?? [];
  const isLoading = allStudentsLoading || studentsPageLoading;

  const { data: courses = [] } = useQuery({
    queryKey: queryKeys.adminCourses,
    queryFn: () => data.adminListCourses(),
  });

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: queryKeys.adminStudent(selectedId ?? ""),
    queryFn: () => data.adminStudentDetail(selectedId as string),
    enabled: Boolean(selectedId),
  });

  const { data: performance, isLoading: performanceLoading } = useQuery({
    queryKey: ["admin-performance", selectedId],
    queryFn: () => data.adminStudentPerformance(selectedId as string),
    enabled: Boolean(selectedId),
  });

  const [form, setForm] = useState({
    full_name: "",
    phone: "",
    grade_level: 1 as GradeLevel,
  });
  const [reason, setReason] = useState("");
  const [statusArmed, setStatusArmed] = useState(false);
  const [tempPassword, setTempPassword] = useState("");
  const [lastPassword, setLastPassword] = useState("");

  const generatePassword = () => {
    const alphabet =
      "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789";
    const bytes = crypto.getRandomValues(new Uint8Array(12));
    return Array.from(bytes, (byte) => alphabet[byte % alphabet.length]).join("");
  };

  useEffect(() => {
    if (!detail) return;
    setForm({
      full_name: detail.profile.full_name,
      phone: detail.profile.phone,
      grade_level: detail.profile.grade_level,
    });
    setReason("");
    setStatusArmed(false);
    setTempPassword("");
    setLastPassword("");
  }, [detail]);

  const filtered = students;

  const stats = useMemo(
    () => ({
      students: studentsAll.length,
      active: studentsAll.filter((student) => student.status === "active").length,
      pending: studentsAll.filter((student) => student.status === "pending").length,
      suspended: studentsAll.filter((student) => student.status === "suspended").length,
      enrollments: studentsAll.reduce((sum, student) => sum + student.enrollments.length, 0),
    }),
    [studentsAll],
  );

  const invalidateStudents = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.adminStudents });
    void queryClient.invalidateQueries({ queryKey: ["admin-students-page"] });
    void queryClient.invalidateQueries({ queryKey: queryKeys.adminOverview });
  };

  const saveProfile = useMutation({
    mutationFn: (student: StudentSummary) =>
      data.adminUpdateStudent(student.id, {
        full_name: form.full_name,
        phone: form.phone,
        grade_level: form.grade_level,
      }),
    onSuccess: (_result, student) => {
      toast.success("تم حفظ بيانات الطالب");
      invalidateStudents();
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminStudent(student.id) });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر حفظ البيانات."),
  });

  const setStatus = useMutation({
    mutationFn: (input: { userId: string; status: AccountStatus; reason: string }) =>
      data.adminSetStudentStatus(
        input.userId,
        input.status,
        input.status === "suspended" ? input.reason : null,
      ),
    onSuccess: (_result, input) => {
      if (input.status === "active") {
        trackEvent("admin_approved", { result: "active" });
      }
      toast.success(
        input.status === "suspended"
          ? "تم إيقاف الحساب وإنهاء جلسته الحالية"
          : "تم تفعيل الحساب من جديد",
      );
      setStatusArmed(false);
      setReason("");
      invalidateStudents();
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminStudent(input.userId) });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر تحديث الحساب."),
  });

  const approvePending = useMutation({
    mutationFn: async () => {
      const pending = studentsAll.filter((student) => student.status === "pending");
      for (const student of pending) {
        await data.adminSetStudentStatus(student.id, "active", null);
      }
      return pending.length;
    },
    onSuccess: (count) => {
      trackEvent("admin_approved", { result: `bulk_${count}` });
      toast.success(`تم قبول ${count} حساب في دفعة واحدة`);
      invalidateStudents();
    },
    onError: (error) =>
      toast.error(
        error instanceof Error ? error.message : "تعذّر قبول الحسابات المعلقة.",
      ),
  });

  const resetPassword = useMutation({
    mutationFn: (input: { userId: string; password: string }) =>
      data.adminSetStudentPassword(input.userId, input.password),
    onSuccess: (_result, input) => {
      setLastPassword(input.password);
      setTempPassword("");
      toast.success("تم تعيين كلمة المرور المؤقتة وإنهاء جلسات الطالب");
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر تعيين كلمة المرور."),
  });

  const resetSession = useMutation({
    mutationFn: (userId: string) => data.adminResetStudentSession(userId),
    onSuccess: (_result, userId) => {
      toast.success("تم إنهاء كل الجلسات المفتوحة للطالب");
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminStudent(userId) });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر إنهاء الجلسة."),
  });

  const toggleEnrollment = useMutation({
    mutationFn: (input: { userId: string; courseId: string; active: boolean }) =>
      data.adminSetEnrollment(input.userId, input.courseId, input.active),
    onSuccess: (_result, input) => {
      toast.success(input.active ? "تم تفعيل الاشتراك يدويًا" : "تم إلغاء الاشتراك");
      invalidateStudents();
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminStudent(input.userId) });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر تحديث الاشتراك."),
  });

  const coursesByGrade = useMemo(() => {
    const map = new Map<number, Course[]>();
    courses.forEach((course) => {
      const list = map.get(course.grade_level) ?? [];
      list.push(course);
      map.set(course.grade_level, list);
    });
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [courses]);

  const exportCsv = () => {
    downloadCsv(`students-${new Date().toISOString().slice(0, 10)}.csv`, [
      ["الاسم", "الهاتف", "الصف", "الحالة", "الكورسات", "الكويزات", "متوسط الدرجات", "دروس مكتملة", "تاريخ التسجيل"],
      ...studentsAll.map((student) => [
        student.full_name,
        student.phone,
        GRADE_LABELS[student.grade_level],
        student.status === "active"
          ? "نشط"
          : student.status === "pending"
            ? "قيد المراجعة"
            : "موقوف",
        student.enrollments.length,
        student.attempts_count,
        `${student.average_score}%`,
        student.completed_lessons,
        formatDate(student.created_at),
      ]),
    ]);
    toast.success(`تم تصدير ${studentsAll.length} طلاب`);
  };

  const selected = students.find((student) => student.id === selectedId) ?? null;
  const joinedAt = detail
    ? new Intl.DateTimeFormat("ar-EG-u-nu-latn", {
        day: "numeric",
        month: "short",
        year: "2-digit",
      }).format(new Date(detail.profile.created_at))
    : "—";
  const enrolledIds = new Set(
    (detail?.enrollments ?? []).filter((row) => row.status === "active").map((row) => row.course_id),
  );

  return (
    <div>
      <AdminHeader
        eyebrow="الطلاب"
        title="إدارة الطلاب والحسابات"
        description="كل بيانات الطالب في مكان واحد: تعديل البيانات، إيقاف أو تفعيل الحساب، إنهاء الجلسات، والتحكم الكامل في الاشتراكات."
        action={
          <Button variant="outline" size="sm" onClick={exportCsv}>
            <Download />
            تصدير CSV
          </Button>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminStat
          label="إجمالي الطلاب"
          value={isLoading ? "—" : formatNumber(stats.students)}
          icon={Users}
        />
        <AdminStat
          label="في انتظار الموافقة"
          value={isLoading ? "—" : formatNumber(stats.pending)}
          icon={Clock3}
          tone="gold"
        />
        <AdminStat
          label="حسابات نشطة"
          value={isLoading ? "—" : formatNumber(stats.active)}
          icon={ShieldCheck}
          tone="success"
        />
        <AdminStat
          label="حسابات موقوفة"
          value={isLoading ? "—" : formatNumber(stats.suspended)}
          icon={ShieldOff}
          tone="danger"
        />
      </div>

      <Card className="overflow-hidden p-0">
        <div className="flex flex-col gap-3 border-b border-border p-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2 className="text-base font-bold">كل الطلاب</h2>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              {isLoading
                ? "بنجهّز القائمة…"
                : `${filtered.length} معروض من ${studentsPage?.total ?? 0} طالب`}
            </p>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            {stats.pending > 0 ? (
              <Button
                size="sm"
                variant="success"
                disabled={approvePending.isPending}
                onClick={() => approvePending.mutate()}
              >
                {approvePending.isPending ? (
                  <Loader2 className="animate-spin" />
                ) : (
                  <ShieldCheck />
                )}
                قبول المعلقين ({stats.pending})
              </Button>
            ) : null}
            <div className="relative w-full sm:w-60">
              <Search className="pointer-events-none absolute end-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setPage(1);
                }}
                placeholder="ابحث بالاسم أو رقم الموبايل..."
                aria-label="ابحث عن طالب بالاسم أو رقم الموبايل"
                className="h-9 pe-9"
              />
            </div>
            <Select
              value={gradeFilter}
              onValueChange={(value) => {
                setGradeFilter(value as GradeFilter);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full text-xs sm:w-32" aria-label="فلتر الصف الدراسي">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الصفوف</SelectItem>
                <SelectItem value="1">أولى ثانوي</SelectItem>
                <SelectItem value="2">تانية ثانوي</SelectItem>
                <SelectItem value="3">تالتة ثانوي</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={statusFilter}
              onValueChange={(value) => {
                setStatusFilter(value as StatusFilter);
                setPage(1);
              }}
            >
              <SelectTrigger className="h-9 w-full text-xs sm:w-32" aria-label="فلتر حالة الحساب">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">كل الحالات</SelectItem>
                <SelectItem value="pending">قيد المراجعة</SelectItem>
                <SelectItem value="active">نشط</SelectItem>
                <SelectItem value="suspended">موقوف</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-28 w-full rounded-xl" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            className="m-4 border-0"
            icon={Users}
            title="مفيش طلاب مطابقين"
            description="جرّب تدور باسم تاني، أو غيّر فلتر الصف والحالة."
          />
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
            {filtered.map((student) => (
              <div
                key={student.id}
                className={cn(
                  "flex flex-col rounded-xl border p-3.5 transition",
                  student.status === "suspended"
                    ? "border-danger/25 bg-danger/[0.03]"
                    : student.status === "pending"
                      ? "border-gold/30 bg-gold/[0.04]"
                      : "border-border hover:border-primary/25",
                )}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={cn(
                      "grid size-10 shrink-0 place-items-center rounded-xl text-xs font-bold",
                      student.status === "suspended"
                        ? "bg-danger/10 text-danger"
                        : student.status === "pending"
                          ? "bg-gold-soft text-gold-text"
                          : "bg-primary-soft text-primary-text",
                    )}
                  >
                    {initials(student.full_name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{student.full_name}</p>
                    <p className="mt-0.5 flex items-center gap-1 font-en text-[10px] text-muted-foreground">
                      <Phone className="size-3" />
                      <span dir="ltr">{student.phone}</span>
                    </p>
                  </div>
                  <div className="flex flex-col items-end gap-1">
                    <Badge variant="secondary">{GRADE_SHORT[student.grade_level]}</Badge>
                    <StatusPill status={student.status} />
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-4 gap-1.5 rounded-lg bg-muted/50 p-2 text-center">
                  <div>
                    <p className="font-en text-xs font-bold">{student.enrollments.length}</p>
                    <p className="text-[11px] text-muted-foreground">كورسات</p>
                  </div>
                  <div>
                    <p className="font-en text-xs font-bold">{student.completed_lessons}</p>
                    <p className="text-[11px] text-muted-foreground">دروس</p>
                  </div>
                  <div>
                    <p className="font-en text-xs font-bold">{student.attempts_count}</p>
                    <p className="text-[11px] text-muted-foreground">كويزات</p>
                  </div>
                  <div>
                    <p className="font-en text-xs font-bold">{student.average_score}%</p>
                    <p className="text-[11px] text-muted-foreground">متوسط</p>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <p className="min-w-0 flex-1 truncate text-[10px] text-muted-foreground">
                    {student.enrollments.length
                      ? student.enrollments.map((row) => row.course.title).join(" • ")
                      : "مفيش اشتراكات"}
                  </p>
                  <Button size="sm" variant="outline" onClick={() => setSelectedId(student.id)}>
                    إدارة
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
        {(studentsPage?.total ?? 0) > (studentsPage?.pageSize ?? 12) ? (
          <div className="flex items-center justify-between border-t border-border px-4 py-3">
            <p className="text-[10px] text-muted-foreground">
              صفحة {studentsPage?.page ?? page} من{" "}
              {Math.max(
                1,
                Math.ceil(
                  (studentsPage?.total ?? 0) /
                    (studentsPage?.pageSize ?? 12),
                ),
              )}
            </p>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                disabled={page <= 1 || studentsPageLoading}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                السابق
              </Button>
              <Button
                size="sm"
                variant="outline"
                disabled={
                  studentsPageLoading ||
                  page * (studentsPage?.pageSize ?? 12) >=
                    (studentsPage?.total ?? 0)
                }
                onClick={() => setPage((value) => value + 1)}
              >
                التالي
              </Button>
            </div>
          </div>
        ) : null}
      </Card>

      <Dialog
        open={selected !== null}
        onOpenChange={(open) => !open && setSelectedId(null)}
      >
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {selected?.full_name}
              {selected ? <StatusPill status={selected.status} /> : null}
            </DialogTitle>
            <DialogDescription>
              <span dir="ltr" className="font-en">
                {detail?.profile.email ?? selected?.phone}
              </span>
              {" — "}
              {selected ? GRADE_LABELS[selected.grade_level] : ""}
            </DialogDescription>
          </DialogHeader>

          {detailLoading || !detail ? (
            <div className="space-y-3">
              <Skeleton className="h-24 rounded-xl" />
              <Skeleton className="h-40 rounded-xl" />
            </div>
          ) : (
            <div className="space-y-5">
              <div className="grid grid-cols-4 gap-2 rounded-xl border border-border bg-muted/40 p-3 text-center">
                <div>
                  <p className="font-en text-base font-bold">
                    {detail.enrollments.filter((row) => row.status === "active").length}
                  </p>
                  <p className="text-[10px] text-muted-foreground">كورسات</p>
                </div>
                <div>
                  <p className="font-en text-base font-bold">{detail.completed_lessons}</p>
                  <p className="text-[10px] text-muted-foreground">دروس مكتملة</p>
                </div>
                <div>
                  <p className="font-en text-base font-bold">{detail.attempts.length}</p>
                  <p className="text-[10px] text-muted-foreground">محاولات</p>
                </div>
                <div>
                  <p className="text-xs font-bold">{joinedAt}</p>
                  <p className="text-[10px] text-muted-foreground">تاريخ التسجيل</p>
                </div>
              </div>

              <section className="rounded-xl border border-border p-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold">
                    <Award className="size-3.5 text-gold-text" />
                    تقرير الأداء ونقاط الضعف
                  </h3>
                  {performance ? (
                    <Badge variant={performance.best_score >= 60 ? "success" : "gold"}>
                      أفضل نتيجة {performance.best_score}%
                    </Badge>
                  ) : null}
                </div>
                {performanceLoading ? (
                  <Skeleton className="mt-3 h-16 rounded-lg" />
                ) : !performance || performance.attempts_count === 0 ? (
                  <p className="mt-2 text-[11px] text-muted-foreground">
                    مفيش محاولات كويز كفاية لبناء تقرير مهارات لسه.
                  </p>
                ) : (
                  <>
                    <div className="mt-3 grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg bg-muted/50 p-2">
                        <p className="font-en text-sm font-bold">{performance.attempts_count}</p>
                        <p className="text-[10px] text-muted-foreground">محاولات</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-2">
                        <p className="font-en text-sm font-bold">{performance.average_score}%</p>
                        <p className="text-[10px] text-muted-foreground">متوسط</p>
                      </div>
                      <div className="rounded-lg bg-muted/50 p-2">
                        <p className="font-en text-sm font-bold">{performance.best_score}%</p>
                        <p className="text-[10px] text-muted-foreground">أفضل</p>
                      </div>
                    </div>
                    {performance.weakest_skills.length ? (
                      <div className="mt-3 space-y-2">
                        <p className="text-[10px] font-semibold text-foreground">
                          أضعف المهارات
                        </p>
                        {performance.weakest_skills.map((skill) => (
                          <div
                            key={skill.skill_area}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="capitalize text-muted-foreground">
                              {skill.skill_area}
                            </span>
                            <span className="font-en font-bold text-danger">
                              {skill.accuracy}%
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </>
                )}
              </section>

              <section>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold">
                  <GraduationCap className="size-3.5 text-primary-text" />
                  بيانات الحساب
                </h3>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="student-name">الاسم بالكامل</Label>
                    <Input
                      id="student-name"
                      value={form.full_name}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, full_name: event.target.value }))
                      }
                      className="h-10"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="student-phone">رقم الموبايل</Label>
                    <Input
                      id="student-phone"
                      dir="ltr"
                      value={form.phone}
                      onChange={(event) =>
                        setForm((current) => ({ ...current, phone: event.target.value }))
                      }
                      className="h-10"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>الصف الدراسي</Label>
                    <Select
                      value={String(form.grade_level)}
                      onValueChange={(value) =>
                        setForm((current) => ({
                          ...current,
                          grade_level: Number(value) as GradeLevel,
                        }))
                      }
                    >
                      <SelectTrigger className="h-10">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="1">الصف الأول الثانوي</SelectItem>
                        <SelectItem value="2">الصف الثاني الثانوي</SelectItem>
                        <SelectItem value="3">الصف الثالث الثانوي</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-end">
                    <Button
                      className="w-full"
                      size="sm"
                      disabled={
                        saveProfile.isPending ||
                        !form.full_name.trim() ||
                        !/^[0-9]{10,15}$/.test(normalizePhone(form.phone))
                      }
                      onClick={() => selected && saveProfile.mutate(selected)}
                    >
                      {saveProfile.isPending ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <Save />
                      )}
                      حفظ التعديلات
                    </Button>
                  </div>
                </div>
              </section>

              <section className="rounded-xl border border-border p-3">
                <h3 className="flex items-center gap-1.5 text-xs font-bold">
                  {detail.profile.status === "active" ? (
                    <ShieldCheck className="size-3.5 text-success-text" />
                  ) : (
                    <ShieldOff className="size-3.5 text-danger" />
                  )}
                  حالة الحساب
                </h3>
                <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
                  إيقاف الحساب بيمنع الطالب من الدخول ومن الدروس والكويزات، وبينهي جلسته
                  المفتوحة فورًا. البيانات والتقدم بيتحفظوا زي ما هما.
                </p>

                {detail.profile.status === "pending" ? (
                  <div className="mt-3 space-y-2">
                    <p className="rounded-lg bg-gold-soft/60 p-2 text-[10px] leading-relaxed text-foreground/80">
                      الحساب اتسجل ومستني مراجعتك. القبول بيفتح له الدخول والكورسات فورًا.
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="success"
                        disabled={setStatus.isPending}
                        onClick={() =>
                          setStatus.mutate({
                            userId: detail.profile.id,
                            status: "active",
                            reason: "",
                          })
                        }
                      >
                        {setStatus.isPending ? (
                          <Loader2 className="animate-spin" />
                        ) : (
                          <ShieldCheck />
                        )}
                        قبول الحساب
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={setStatus.isPending}
                        onClick={() =>
                          setStatus.mutate({
                            userId: detail.profile.id,
                            status: "suspended",
                            reason: "مرفوض في مراجعة الحساب",
                          })
                        }
                      >
                        <ShieldOff />
                        رفض
                      </Button>
                    </div>
                  </div>
                ) : detail.profile.status === "suspended" ? (
                  <div className="mt-3 space-y-2">
                    {detail.profile.suspended_reason ? (
                      <p className="rounded-lg bg-danger/5 p-2 text-[10px] text-danger">
                        سبب الإيقاف: {detail.profile.suspended_reason}
                      </p>
                    ) : null}
                    <Button
                      size="sm"
                      variant="success"
                      disabled={setStatus.isPending}
                      onClick={() =>
                        setStatus.mutate({
                          userId: detail.profile.id,
                          status: "active",
                          reason: "",
                        })
                      }
                    >
                      {setStatus.isPending ? <Loader2 className="animate-spin" /> : null}
                      إعادة تفعيل الحساب
                    </Button>
                  </div>
                ) : statusArmed ? (
                  <div className="mt-3 space-y-2">
                    <Input
                      value={reason}
                      onChange={(event) => setReason(event.target.value)}
                      placeholder="سبب الإيقاف (اختياري، بيتسجل في الملف)"
                      className="h-9 text-xs"
                    />
                    <div className="flex gap-2">
                      <Button
                        size="sm"
                        variant="destructive"
                        disabled={setStatus.isPending}
                        onClick={() =>
                          setStatus.mutate({
                            userId: detail.profile.id,
                            status: "suspended",
                            reason,
                          })
                        }
                      >
                        {setStatus.isPending ? <Loader2 className="animate-spin" /> : null}
                        تأكيد الإيقاف
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => setStatusArmed(false)}>
                        إلغاء
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button size="sm" variant="destructive" onClick={() => setStatusArmed(true)}>
                      <ShieldOff />
                      إيقاف الحساب
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={resetSession.isPending}
                      onClick={() => resetSession.mutate(detail.profile.id)}
                    >
                      {resetSession.isPending ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <LogOut />
                      )}
                      إنهاء الجلسات
                    </Button>
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-border p-3">
                <h3 className="flex items-center gap-1.5 text-xs font-bold">
                  <KeyRound className="size-3.5 text-primary-text" />
                  كلمة المرور
                </h3>
                <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground">
                  كلمات المرور متخزنة مشفّرة (Hash) ومستحيل استرجاعها — لا أنت ولا أي حد.
                  لكن تقدر تحط كلمة مرور مؤقتة جديدة في ثانية (زر «توليد»)، وتبعتها
                  للطالب على واتساب، وأي جهاز مفتوح عليه هيتقفل فورًا.
                </p>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <Input
                    value={tempPassword}
                    onChange={(event) => setTempPassword(event.target.value)}
                    placeholder="كلمة مرور مؤقتة (8 أحرف على الأقل)"
                    dir="ltr"
                    className="h-9 flex-1 font-en"
                  />
                  <Button
                    size="sm"
                    variant="outline"
                    type="button"
                    onClick={() => setTempPassword(generatePassword())}
                  >
                    توليد
                  </Button>
                  <Button
                    size="sm"
                    disabled={tempPassword.length < 8 || resetPassword.isPending}
                    onClick={() =>
                      resetPassword.mutate({
                        userId: detail.profile.id,
                        password: tempPassword,
                      })
                    }
                  >
                    {resetPassword.isPending ? <Loader2 className="animate-spin" /> : null}
                    تعيين
                  </Button>
                </div>
                {lastPassword ? (
                  <div className="mt-2 flex items-center justify-between gap-2 rounded-lg border border-success/25 bg-success-soft/40 p-2">
                    <span className="font-en text-[11px] font-bold" dir="ltr">
                      {lastPassword}
                    </span>
                    <div className="flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => {
                          void navigator.clipboard.writeText(lastPassword);
                          toast.success("تم نسخ كلمة المرور");
                        }}
                      >
                        <Copy />
                        نسخ
                      </Button>
                      <Button size="sm" variant="outline" asChild>
                        <a
                          href={whatsappUrl(
                            detail.profile.phone
                              .replace(/\D/g, "")
                              .replace(/^0/, "20"),
                            `السلام عليكم ${detail.profile.full_name}، تم تعيين كلمة مرور مؤقتة لحسابك على منصة المستر: ${lastPassword}\nسجّل من https://elmestar.deutche042.workers.dev/auth وغيّرها بعد الدخول.`,
                          )}
                          target="_blank"
                          rel="noreferrer"
                        >
                          <MessageCircle />
                          واتساب
                        </a>
                      </Button>
                    </div>
                  </div>
                ) : null}
              </section>

              <section>
                <h3 className="mb-2 flex items-center justify-between text-xs font-bold">
                  <span className="flex items-center gap-1.5">
                    <KeyRound className="size-3.5 text-gold-text" />
                    الاشتراكات
                  </span>
                  <span className="font-en text-[10px] font-medium text-muted-foreground">
                    {enrolledIds.size} فعّال
                  </span>
                </h3>
                <div className="space-y-3">
                  {coursesByGrade.map(([grade, gradeCourses]) => (
                    <div key={grade}>
                      <p className="mb-1.5 text-[10px] font-semibold text-muted-foreground">
                        {GRADE_LABELS[grade]}
                      </p>
                      <div className="space-y-1.5">
                        {gradeCourses.map((course) => {
                          const enrolled = enrolledIds.has(course.id);
                          return (
                            <div
                              key={course.id}
                              className={cn(
                                "flex items-center justify-between gap-3 rounded-xl border p-2.5 transition",
                                enrolled
                                  ? "border-success/25 bg-success-soft/40"
                                  : "border-border",
                              )}
                            >
                              <div className="min-w-0">
                                <p className="truncate text-xs font-medium">{course.title}</p>
                                <p className="mt-0.5 text-[10px] text-muted-foreground">
                                  {COURSE_TYPE_LABELS[course.course_type]} •{" "}
                                  {course.is_free
                                    ? "مجاني"
                                    : course.price_display
                                      ? `${course.price_display} ج.م`
                                      : "بكود"}
                                </p>
                              </div>
                              <div className="flex shrink-0 items-center gap-2">
                                {toggleEnrollment.isPending &&
                                toggleEnrollment.variables?.courseId === course.id ? (
                                  <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
                                ) : null}
                                <Switch
                                  checked={enrolled}
                                  aria-label={`تفعيل كورس ${course.title}`}
                                  disabled={toggleEnrollment.isPending}
                                  onCheckedChange={(checked) =>
                                    toggleEnrollment.mutate({
                                      userId: detail.profile.id,
                                      courseId: course.id,
                                      active: checked,
                                    })
                                  }
                                />
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </section>

              {detail.grade_grants.length || detail.lesson_grants_count ? (
                <section className="rounded-xl border border-gold/25 bg-gold/[0.04] p-3">
                  <h3 className="flex items-center gap-1.5 text-xs font-bold">
                    <Layers className="size-3.5 text-gold-text" />
                    صلاحيات فتحها الأكواد
                  </h3>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {detail.grade_grants.map((grant) => (
                      <Badge key={`${grant.grade_level}-${grant.term}`} variant="gold">
                        {GRADE_SHORT[grant.grade_level]} •{" "}
                        {grant.term === 0 ? "كل الترمين" : `الترم ${grant.term}`}
                      </Badge>
                    ))}
                    {detail.lesson_grants_count ? (
                      <Badge variant="secondary">
                        {detail.lesson_grants_count} حصة مفتوحة
                      </Badge>
                    ) : null}
                  </div>
                </section>
              ) : null}

              <section>
                <h3 className="mb-2 flex items-center gap-1.5 text-xs font-bold">
                  <Award className="size-3.5 text-gold-text" />
                  آخر محاولات الكويزات
                </h3>
                {detail.attempts.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-border p-3 text-center text-[10px] text-muted-foreground">
                    الطالب لسه محلش أي كويز.
                  </p>
                ) : (
                  <div className="divide-y divide-border rounded-xl border border-border">
                    {detail.attempts.slice(0, 8).map((attempt) => (
                      <div key={attempt.id} className="flex items-center gap-3 p-2.5">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-semibold">
                            {attempt.quiz_title}
                          </p>
                          <p className="mt-0.5 truncate text-[10px] text-muted-foreground">
                            {attempt.course_title} • {formatDate(attempt.completed_at)}
                          </p>
                        </div>
                        <span
                          className={cn(
                            "font-en text-xs font-extrabold",
                            percent(attempt.score, attempt.total_questions) >= 60
                              ? "text-success-text"
                              : "text-danger",
                          )}
                        >
                          {attempt.score}/{attempt.total_questions}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
