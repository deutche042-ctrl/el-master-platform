import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Award,
  BookOpen,
  GraduationCap,
  Loader2,
  Phone,
  Search,
  Settings2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { AdminHeader, AdminStat } from "@/components/admin/AdminHeader";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { EmptyState } from "@/components/common/EmptyState";
import { queryKeys } from "@/hooks/useCourses";
import { data } from "@/lib/data";
import type { Course } from "@/types/database";
import {
  COURSE_TYPE_LABELS,
  GRADE_LABELS,
  GRADE_SHORT,
  cn,
  formatNumber,
  initials,
} from "@/lib/utils";

export function AdminStudents() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const { data: students = [], isLoading } = useQuery({
    queryKey: queryKeys.adminStudents,
    queryFn: () => data.adminListStudents(),
  });

  const { data: courses = [] } = useQuery({
    queryKey: queryKeys.adminCourses,
    queryFn: () => data.adminListCourses(),
  });

  const selectedStudent = students.find((student) => student.id === selectedId) ?? null;

  const filtered = useMemo(() => {
    const normalized = search.trim().toLowerCase();
    if (!normalized) return students;
    return students.filter(
      (student) =>
        student.full_name.toLowerCase().includes(normalized) ||
        student.phone.includes(normalized),
    );
  }, [students, search]);

  const stats = useMemo(
    () => ({
      students: students.length,
      enrollments: students.reduce(
        (sum, student) => sum + student.enrollments.length,
        0,
      ),
      attempts: students.reduce((sum, student) => sum + student.attempts_count, 0),
      average: students.length
        ? Math.round(
            students.reduce((sum, student) => sum + student.average_score, 0) /
              students.length,
          )
        : 0,
    }),
    [students],
  );

  const toggleEnrollment = useMutation({
    mutationFn: (input: { userId: string; courseId: string; active: boolean }) =>
      data.adminSetEnrollment(input.userId, input.courseId, input.active),
    onSuccess: (_result, input) => {
      toast.success(input.active ? "تم تفعيل الاشتراك يدويًا" : "تم إلغاء الاشتراك");
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminStudents });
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

  return (
    <div>
      <AdminHeader
        eyebrow="الطلاب"
        title="إدارة الطلاب والاشتراكات"
        description="ابحث باسم الطالب أو رقم الموبايل، وشوف كورساته، وفعّل أو ألغِ اشتراك يدويًا في ثانية — من غير كود."
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminStat label="إجمالي الطلاب" value={formatNumber(stats.students)} icon={Users} />
        <AdminStat
          label="اشتراكات نشطة"
          value={formatNumber(stats.enrollments)}
          icon={BookOpen}
          tone="success"
        />
        <AdminStat
          label="محاولات كويزات"
          value={formatNumber(stats.attempts)}
          icon={Settings2}
          tone="gold"
        />
        <AdminStat
          label="متوسط الدرجات"
          value={`${formatNumber(stats.average)}%`}
          icon={Award}
        />
      </div>

      <Card className="overflow-hidden p-0">
        <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-bold">كل الطلاب</h2>
            <p className="mt-0.5 text-[10px] text-muted-foreground">
              {filtered.length} طالب
            </p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute end-3 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="ابحث بالاسم أو رقم الموبايل..."
              className="h-9 pe-9 text-xs"
            />
          </div>
        </div>

        {isLoading ? (
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-24 w-full rounded-xl" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <EmptyState
            className="m-4 border-0"
            icon={Users}
            title="مفيش طلاب مطابقين"
            description="جرّب تدور باسم تاني أو رقم موبايل مختلف."
          />
        ) : (
          <div className="grid gap-3 p-4 sm:grid-cols-2">
            {filtered.map((student) => (
              <div
                key={student.id}
                className="flex flex-col rounded-xl border border-border p-3.5 transition hover:border-primary/25"
              >
                <div className="flex items-start gap-2.5">
                  <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-xs font-bold text-primary">
                    {initials(student.full_name)}
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold">{student.full_name}</p>
                    <p className="mt-0.5 flex items-center gap-1 font-en text-[10px] text-muted-foreground">
                      <Phone className="size-3" />
                      <span dir="ltr">{student.phone}</span>
                    </p>
                  </div>
                  <Badge variant="secondary">{GRADE_SHORT[student.grade_level]}</Badge>
                </div>

                <div className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-muted/50 p-2 text-center">
                  <div>
                    <p className="font-en text-sm font-bold">{student.enrollments.length}</p>
                    <p className="text-[10px] text-muted-foreground">كورسات</p>
                  </div>
                  <div>
                    <p className="font-en text-sm font-bold">{student.attempts_count}</p>
                    <p className="text-[10px] text-muted-foreground">كويزات</p>
                  </div>
                  <div>
                    <p className="font-en text-sm font-bold">{student.average_score}%</p>
                    <p className="text-[10px] text-muted-foreground">متوسط</p>
                  </div>
                </div>

                <div className="mt-3 flex items-center justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    {student.enrollments.length ? (
                      <p className="truncate text-[10px] text-muted-foreground">
                        {student.enrollments.map((row) => row.course.title).join(" • ")}
                      </p>
                    ) : (
                      <p className="text-[10px] text-muted-foreground">مفيش اشتراكات</p>
                    )}
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setSelectedId(student.id)}
                  >
                    <Settings2 />
                    إدارة
                  </Button>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Dialog
        open={selectedStudent !== null}
        onOpenChange={(open) => !open && setSelectedId(null)}
      >
        <DialogContent className="max-h-[88vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>اشتراكات {selectedStudent?.full_name}</DialogTitle>
            <DialogDescription>
              <span dir="ltr" className="font-en">
                {selectedStudent?.phone}
              </span>
              {" — "}
              {selectedStudent ? GRADE_LABELS[selectedStudent.grade_level] : ""}
            </DialogDescription>
          </DialogHeader>

          {selectedStudent ? (
            <div className="space-y-4">
              <div className="grid grid-cols-3 gap-2 rounded-xl border border-border bg-muted/40 p-3 text-center">
                <div>
                  <p className="font-en text-base font-bold">
                    {selectedStudent.enrollments.length}
                  </p>
                  <p className="text-[10px] text-muted-foreground">كورسات مفعّلة</p>
                </div>
                <div>
                  <p className="font-en text-base font-bold">
                    {selectedStudent.attempts_count}
                  </p>
                  <p className="text-[10px] text-muted-foreground">كويزات</p>
                </div>
                <div>
                  <p className="font-en text-base font-bold">
                    {selectedStudent.average_score}%
                  </p>
                  <p className="text-[10px] text-muted-foreground">متوسط الدرجات</p>
                </div>
              </div>

              <div className="space-y-4">
                {coursesByGrade.map(([grade, gradeCourses]) => (
                  <div key={grade}>
                    <div className="mb-2 flex items-center gap-2">
                      <GraduationCap className="size-3.5 text-primary" />
                      <p className="text-xs font-semibold">{GRADE_LABELS[grade]}</p>
                    </div>
                    <div className="space-y-1.5">
                      {gradeCourses.map((course) => {
                        const enrolled = selectedStudent.enrollments.some(
                          (row) => row.course_id === course.id,
                        );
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
                                {course.is_free ? "مجاني" : `${course.price_display} ج.م`}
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
                                    userId: selectedStudent.id,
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

              <p className="rounded-xl border border-border bg-muted/40 p-3 text-[10px] leading-relaxed text-muted-foreground">
                التفعيل اليدوي بيضيف اشتراك بمصدر «manual_admin» وبيظهر للطالب فورًا.
                إلغاء التفعيل بيوقف وصوله للكورس من غير حذف تقدمه.
              </p>
            </div>
          ) : null}
        </DialogContent>
      </Dialog>
    </div>
  );
}
