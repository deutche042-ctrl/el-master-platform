import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  FileText,
  Layers,
  ListChecks,
  Loader2,
  Pencil,
  Plus,
  Trash2,
  Upload,
  Users,
  Video,
} from "lucide-react";
import { toast } from "sonner";
import { AdminHeader, AdminStat } from "@/components/admin/AdminHeader";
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
import { Textarea } from "@/components/ui/input";
import { EmptyState } from "@/components/common/EmptyState";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { queryKeys } from "@/hooks/useCourses";
import { data } from "@/lib/data";
import { publishWarnings } from "@/lib/publishGuidance";
import type {
  Course,
  CourseAudienceRow,
  CourseType,
  GradeLevel,
  LessonType,
  VideoProvider,
} from "@/types/database";
import {
  COURSE_GRADIENTS,
  COURSE_TYPE_LABELS,
  GRADE_LABELS,
  GRADE_SHORT,
  LESSON_TYPE_LABELS,
  cn,
  formatDate,
  formatDuration,
  formatNumber,
} from "@/lib/utils";

interface CourseForm {
  id?: string;
  title: string;
  description: string;
  grade_level: GradeLevel;
  course_type: CourseType;
  term: string;
  is_free: boolean;
  is_published: boolean;
  sort_order: string;
  thumbnail_url: string;
}

interface ModuleForm {
  id?: string;
  title: string;
  sort_order: string;
}

interface LessonForm {
  id?: string;
  module_id: string;
  title: string;
  lesson_type: LessonType;
  video_provider: VideoProvider;
  video_ref: string;
  pdf_url: string;
  duration_minutes: string;
  is_free_preview: boolean;
  sort_order: string;
}

const emptyCourse: CourseForm = {
  title: "",
  description: "",
  grade_level: 1,
  course_type: "unit",
  term: "1",
  is_free: false,
  is_published: false,
  sort_order: "0",
  thumbnail_url: "",
};

const emptyLesson = (moduleId: string): LessonForm => ({
  module_id: moduleId,
  title: "",
  lesson_type: "explanation",
  video_provider: "r2",
  video_ref: "",
  pdf_url: "",
  duration_minutes: "20",
  is_free_preview: false,
  sort_order: "0",
});

const lessonIcon = {
  explanation: Video,
  homework_solution: BookOpen,
  pdf: FileText,
  quiz: ListChecks,
};

export function AdminCourses() {
  const queryClient = useQueryClient();
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [courseForm, setCourseForm] = useState<CourseForm | null>(null);
  const [moduleForm, setModuleForm] = useState<ModuleForm | null>(null);
  const [lessonForm, setLessonForm] = useState<LessonForm | null>(null);
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [uploading, setUploading] = useState<"cover" | "pdf" | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{
    kind: "course" | "module" | "lesson";
    id: string;
    title: string;
  } | null>(null);

  const { data: courses = [], isLoading } = useQuery({
    queryKey: queryKeys.adminCourses,
    queryFn: () => data.adminListCourses(),
  });

  const selected = courses.find((course) => course.id === selectedId) ?? courses[0] ?? null;

  const { data: content = [], isLoading: contentLoading } = useQuery({
    queryKey: ["admin-content", selected?.id],
    queryFn: () => data.adminGetCourseContent(selected?.id as string),
    enabled: Boolean(selected?.id),
  });

  const { data: contentGaps } = useQuery({
    queryKey: queryKeys.adminContentGaps,
    queryFn: () => data.adminContentGaps(),
  });

  const audienceQuery = useQuery({
    queryKey: ["admin-audience", selected?.id ?? ""],
    queryFn: () => data.adminCourseAudience(selected?.id as string),
    enabled: audienceOpen && Boolean(selected?.id),
  });

  const uploadMedia = async (file: File, kind: "cover" | "pdf") => {
    setUploading(kind);
    try {
      const url = await data.uploadCourseMedia(file, kind === "cover" ? "covers" : "pdfs");
      if (kind === "cover") {
        setCourseForm((form) => (form ? { ...form, thumbnail_url: url } : form));
      } else {
        setLessonForm((form) => (form ? { ...form, pdf_url: url } : form));
      }
      toast.success(kind === "cover" ? "تم رفع صورة الغلاف" : "تم رفع ملف الـ PDF");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "تعذّر رفع الملف.");
    } finally {
      setUploading(null);
    }
  };

  const stats = useMemo(
    () => ({
      total: courses.length,
      published: courses.filter((course) => course.is_published).length,
      free: courses.filter((course) => course.is_free).length,
      lessons: content.reduce((sum, module) => sum + module.lessons.length, 0),
    }),
    [courses, content],
  );

  const warnIfPublishing = (courseId: string | undefined, published: boolean) => {
    if (!courseId || !published || !contentGaps) return;
    const previous = courses.find((course) => course.id === courseId);
    if (previous?.is_published) return;
    const warnings = publishWarnings(contentGaps, courseId);
    if (warnings.length > 0) {
      toast.warning(warnings.join(" "), { duration: 8000 });
    }
  };

  const refreshCourses = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.adminCourses });
    void queryClient.invalidateQueries({ queryKey: ["courses"] });
  };
  const refreshContent = (courseId?: string) => {
    void queryClient.invalidateQueries({ queryKey: ["admin-content", courseId ?? selected?.id] });
  };

  const courseMutation = useMutation({
    mutationFn: (form: CourseForm) =>
      data.adminSaveCourse({
        id: form.id,
        title: form.title.trim(),
        description: form.description.trim(),
        grade_level: form.grade_level,
        course_type: form.course_type,
        term: form.term === "0" ? null : (Number(form.term) as 1 | 2),
        is_free: form.is_free,
        is_published: form.is_published,
        sort_order: Number(form.sort_order) || 0,
        thumbnail_url: form.thumbnail_url.trim() || null,
      }),
    onSuccess: (course) => {
      toast.success(courseForm?.id ? "تم تحديث الكورس" : "تم إنشاء الكورس");
      setCourseForm(null);
      setSelectedId(course.id);
      refreshCourses();
      refreshContent(course.id);
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminContentGaps });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر حفظ الكورس."),
  });

  const deleteCourse = useMutation({
    mutationFn: (courseId: string) => data.adminDeleteCourse(courseId),
    onSuccess: () => {
      toast.success("تم حذف الكورس وكل محتواه");
      setDeleteTarget(null);
      setSelectedId(null);
      refreshCourses();
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر حذف الكورس."),
  });

  const blockMutation = useMutation({
    mutationFn: (input: { userId: string; blocked: boolean }) =>
      data.adminSetCourseBlock(input.userId, selected?.id as string, input.blocked),
    onSuccess: (_result, input) => {
      toast.success(input.blocked ? "تم منع الطالب من الكورس" : "تم رفع المنع");
      void queryClient.invalidateQueries({ queryKey: ["admin-audience", selected?.id] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminStudents });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر تحديث المنع."),
  });

  const audienceEnrollmentMutation = useMutation({
    mutationFn: (input: { userId: string; active: boolean }) =>
      data.adminSetEnrollment(input.userId, selected?.id as string, input.active),
    onSuccess: (_result, input) => {
      toast.success(input.active ? "تم فتح الكورس للطالب" : "تم إلغاء اشتراك الطالب");
      void queryClient.invalidateQueries({ queryKey: ["admin-audience", selected?.id] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminStudents });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر تحديث الوصول."),
  });

  const publishMutation = useMutation({
    mutationFn: (input: { id: string; published: boolean }) =>
      data.adminSaveCourse({ id: input.id, is_published: input.published }),
    onSuccess: (_result, input) => {
      toast.success(input.published ? "تم نشر الكورس" : "تم إخفاء الكورس");
      refreshCourses();
      refreshContent(input.id);
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر تحديث حالة النشر."),
  });

  const moduleMutation = useMutation({
    mutationFn: (form: ModuleForm) =>
      data.adminSaveModule({
        id: form.id,
        course_id: selected?.id,
        title: form.title.trim(),
        sort_order: Number(form.sort_order) || 0,
      }),
    onSuccess: () => {
      toast.success("تم حفظ الوحدة");
      setModuleForm(null);
      refreshContent();
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر حفظ الوحدة."),
  });

  const deleteModule = useMutation({
    mutationFn: (moduleId: string) => data.adminDeleteModule(moduleId),
    onSuccess: () => {
      toast.success("تم حذف الوحدة ودروسها");
      setDeleteTarget(null);
      refreshContent();
      refreshCourses();
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر حذف الوحدة."),
  });

  const lessonMutation = useMutation({
    mutationFn: (form: LessonForm) =>
      data.adminSaveLesson({
        id: form.id,
        module_id: form.module_id,
        title: form.title.trim(),
        lesson_type: form.lesson_type,
        video_provider: form.video_provider,
        video_ref: form.video_ref.trim() || null,
        pdf_url: form.pdf_url.trim() || null,
        duration_minutes: Number(form.duration_minutes) || 0,
        is_free_preview: form.is_free_preview,
        sort_order: Number(form.sort_order) || 0,
      }),
    onSuccess: () => {
      toast.success("تم حفظ الدرس");
      setLessonForm(null);
      refreshContent();
      refreshCourses();
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminContentGaps });
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminQuizzes });
      void queryClient.invalidateQueries({ queryKey: ["admin-quiz-lessons"] });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر حفظ الدرس."),
  });

  const deleteLesson = useMutation({
    mutationFn: (lessonId: string) => data.adminDeleteLesson(lessonId),
    onSuccess: () => {
      toast.success("تم حذف الدرس");
      setDeleteTarget(null);
      refreshContent();
      refreshCourses();
      void queryClient.invalidateQueries({ queryKey: queryKeys.adminQuizzes });
    },
    onError: (error) =>
      toast.error(error instanceof Error ? error.message : "تعذّر حذف الدرس."),
  });

  const openEditCourse = (course: Course) => {
    setCourseForm({
      id: course.id,
      title: course.title,
      description: course.description ?? "",
      grade_level: course.grade_level,
      course_type: course.course_type,
      term: course.term ? String(course.term) : "0",
      is_free: course.is_free,
      is_published: course.is_published,
      sort_order: String(course.sort_order),
      thumbnail_url: course.thumbnail_url ?? "",
    });
  };

  const confirmDeleteCourse = () => {
    if (!selected) return;
    setDeleteTarget({
      kind: "course",
      id: selected.id,
      title: selected.title,
    });
  };

  return (
    <div>
      <AdminHeader
        eyebrow="إدارة المحتوى"
        title="الكورسات والوحدات والدروس"
        description="أنشئ الكورسات، رتّب الوحدات، وأضف الدروس والفيديوهات والملخصات. كل تعديل بيظهر للطلاب فورًا بعد النشر."
        action={
          <Button onClick={() => setCourseForm({ ...emptyCourse })}>
            <Plus />
            كورس جديد
          </Button>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <AdminStat label="إجمالي الكورسات" value={formatNumber(stats.total)} icon={BookOpen} />
        <AdminStat
          label="كورسات منشورة"
          value={formatNumber(stats.published)}
          icon={Layers}
          tone="success"
        />
        <AdminStat
          label="كورسات مجانية"
          value={formatNumber(stats.free)}
          icon={FileText}
          tone="gold"
        />
        <AdminStat
          label="دروس في الكورس المحدد"
          value={formatNumber(stats.lessons)}
          icon={ListChecks}
        />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[320px_minmax(0,1fr)] lg:items-start">
        <Card className="p-3">
          <div className="flex items-center justify-between px-1.5 pb-2">
            <p className="text-xs font-semibold">كل الكورسات</p>
            <span className="text-[10px] text-muted-foreground">{courses.length}</span>
          </div>
          {isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 5 }).map((_, index) => (
                <Skeleton key={index} className="h-14 w-full" />
              ))}
            </div>
          ) : courses.length === 0 ? (
            <p className="p-4 text-center text-xs text-muted-foreground">
              مفيش كورسات. ابدأ بإضافة كورس جديد.
            </p>
          ) : (
            <div className="max-h-[65vh] space-y-1 overflow-y-auto pe-1">
              {courses.map((course) => {
                const active = course.id === selected?.id;
                return (
                  <button
                    key={course.id}
                    onClick={() => setSelectedId(course.id)}
                    className={cn(
                      "flex w-full items-center gap-2.5 rounded-xl border p-2 text-start transition",
                      active
                        ? "border-primary/30 bg-primary-soft"
                        : "border-transparent hover:bg-muted",
                    )}
                  >
                    <span
                      className={cn(
                        "grid size-9 shrink-0 place-items-center rounded-lg bg-gradient-to-br text-white",
                        COURSE_GRADIENTS[course.course_type],
                      )}
                    >
                      <BookOpen className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold">{course.title}</span>
                      <span className="mt-0.5 block text-[10px] text-muted-foreground">
                        {GRADE_SHORT[course.grade_level]} • {COURSE_TYPE_LABELS[course.course_type]}
                      </span>
                    </span>
                    <span
                      className={cn(
                        "size-1.5 shrink-0 rounded-full",
                        course.is_published ? "bg-success" : "bg-muted-foreground",
                      )}
                    />
                  </button>
                );
              })}
            </div>
          )}
        </Card>

        <div className="min-w-0 space-y-5">
          {!selected ? (
            <EmptyState
              icon={BookOpen}
              title="ابدأ بإنشاء أول كورس"
              description="الكورس بيحتوي على وحدات، وكل وحدة فيها دروس شرح وحل واجب وملخصات وكويزات."
              action={
                <Button onClick={() => setCourseForm({ ...emptyCourse })}>
                  <Plus />
                  كورس جديد
                </Button>
              }
            />
          ) : (
            <>
              <Card className="p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Badge variant="outline">
                        {COURSE_TYPE_LABELS[selected.course_type]}
                      </Badge>
                      <Badge variant="secondary">{GRADE_LABELS[selected.grade_level]}</Badge>
                      {selected.is_free ? <Badge variant="success">مجاني</Badge> : null}
                      <Badge variant={selected.is_published ? "success" : "secondary"}>
                        {selected.is_published ? "منشور" : "مخفي"}
                      </Badge>
                    </div>
                    <h2 className="mt-2 text-xl font-bold">{selected.title}</h2>
                    <p className="mt-1 max-w-xl text-xs leading-relaxed text-muted-foreground">
                      {selected.description || "مفيش وصف للكورس لسه."}
                    </p>
                    <p className="mt-2 text-[11px] text-muted-foreground">
                      الوصول بكود التفعيل • ترتيب: {selected.sort_order}
                    </p>
                  </div>
                  <div className="flex w-full flex-wrap items-center gap-1.5 sm:w-auto sm:shrink-0">
                    <Button variant="outline" size="sm" onClick={() => setAudienceOpen(true)}>
                      <Users />
                      الحضور والوصول
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => openEditCourse(selected)}>
                      <Pencil />
                      تعديل
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-danger hover:bg-danger/10"
                      onClick={confirmDeleteCourse}
                      aria-label="حذف الكورس"
                    >
                      <Trash2 className="size-4" />
                    </Button>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between rounded-xl border border-border bg-muted/40 p-3">
                  <div>
                    <p className="text-xs font-semibold">حالة النشر</p>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      الكورس المخفي مش بيظهر للطلاب.
                    </p>
                  </div>
                  <Switch
                    checked={selected.is_published}
                    aria-label="نشر الكورس"
                    disabled={publishMutation.isPending}
                    onCheckedChange={(checked) => {
                      warnIfPublishing(selected.id, checked);
                      publishMutation.mutate({ id: selected.id, published: checked });
                    }}
                  />
                </div>
              </Card>

              <div>
                <div className="mb-3 flex items-center justify-between">
                  <div>
                    <h3 className="text-base font-bold">الوحدات والدروس</h3>
                    <p className="mt-0.5 text-[10px] text-muted-foreground">
                      {content.length} وحدة • {stats.lessons} درس
                    </p>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => setModuleForm({ title: "", sort_order: String(content.length + 1) })}
                  >
                    <Plus />
                    إضافة وحدة
                  </Button>
                </div>

                {contentLoading ? (
                  <div className="space-y-3">
                    <Skeleton className="h-28 w-full rounded-2xl" />
                    <Skeleton className="h-28 w-full rounded-2xl" />
                  </div>
                ) : content.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border p-8 text-center">
                    <p className="text-sm font-semibold">مفيش وحدات</p>
                    <p className="mt-1 text-xs text-muted-foreground">
                      أضف أول وحدة، وبعدها ابدأ تضيف الدروس.
                    </p>
                    <Button
                      size="sm"
                      className="mt-3"
                      onClick={() => setModuleForm({ title: "", sort_order: "1" })}
                    >
                      <Plus />
                      إضافة وحدة
                    </Button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {content.map((module, moduleIndex) => (
                      <Card key={module.id} className="overflow-hidden p-0">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 p-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-primary-soft font-en text-[10px] font-bold text-primary-text">
                              {moduleIndex + 1}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-xs font-semibold">{module.title}</p>
                              <p className="text-[10px] text-muted-foreground">
                                {module.lessons.length} دروس •{" "}
                                {formatDuration(
                                  module.lessons.reduce(
                                    (sum, lesson) => sum + lesson.duration_minutes,
                                    0,
                                  ),
                                )}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-[10px]"
                              onClick={() => setLessonForm({ ...emptyLesson(module.id) })}
                            >
                              <Plus className="size-3" />
                              درس
                            </Button>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              onClick={() =>
                                setModuleForm({
                                  id: module.id,
                                  title: module.title,
                                  sort_order: String(module.sort_order),
                                })
                              }
                              aria-label="تعديل الوحدة"
                            >
                              <Pencil className="size-3.5" />
                            </Button>
                            <Button
                              size="icon-sm"
                              variant="ghost"
                              className="text-danger hover:bg-danger/10"
                              onClick={() =>
                                setDeleteTarget({
                                  kind: "module",
                                  id: module.id,
                                  title: module.title,
                                })
                              }
                              aria-label="حذف الوحدة"
                            >
                              <Trash2 className="size-3.5" />
                            </Button>
                          </div>
                        </div>

                        {module.lessons.length === 0 ? (
                          <p className="p-4 text-center text-[11px] text-muted-foreground">
                            مفيش دروس في الوحدة دي.
                          </p>
                        ) : (
                          <div className="divide-y divide-border">
                            {module.lessons.map((lesson) => {
                              const Icon = lessonIcon[lesson.lesson_type] ?? Video;
                              return (
                                <div
                                  key={lesson.id}
                                  className="flex items-center gap-2.5 p-2.5 ps-3"
                                >
                                  <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                                    <Icon className="size-3.5" />
                                  </span>
                                  <div className="min-w-0 flex-1">
                                    <p className="truncate text-[11px] font-medium">
                                      {lesson.title}
                                    </p>
                                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[10px] text-muted-foreground">
                                      <span>{LESSON_TYPE_LABELS[lesson.lesson_type]}</span>
                                      <span>• {lesson.duration_minutes} دقيقة</span>
                                      {lesson.is_free_preview ? (
                                        <span className="font-semibold text-success-text">
                                          معاينة مجانية
                                        </span>
                                      ) : null}
                                    </p>
                                  </div>
                                  {lesson.lesson_type === "quiz" ? (
                                    <Badge variant="gold" className="hidden sm:inline-flex">
                                      كويز
                                    </Badge>
                                  ) : null}
                                  <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    aria-label="تعديل الدرس"
                                    onClick={() =>
                                      setLessonForm({
                                        id: lesson.id,
                                        module_id: module.id,
                                        title: lesson.title,
                                        lesson_type: lesson.lesson_type,
                                        video_provider: lesson.video_provider,
                                        video_ref: lesson.video_ref ?? "",
                                        pdf_url: lesson.pdf_url ?? "",
                                        duration_minutes: String(lesson.duration_minutes),
                                        is_free_preview: lesson.is_free_preview,
                                        sort_order: String(lesson.sort_order),
                                      })
                                    }
                                  >
                                    <Pencil className="size-3.5" />
                                  </Button>
                                  <Button
                                    size="icon-sm"
                                    variant="ghost"
                                    className="text-danger hover:bg-danger/10"
                                    aria-label="حذف الدرس"
                                    onClick={() =>
                                      setDeleteTarget({
                                        kind: "lesson",
                                        id: lesson.id,
                                        title: lesson.title,
                                      })
                                    }
                                  >
                                    <Trash2 className="size-3.5" />
                                  </Button>
                                </div>
                              );
                            })}
                          </div>
                        )}
                      </Card>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Course dialog */}
      <Dialog open={courseForm !== null} onOpenChange={(open) => !open && setCourseForm(null)}>
        <DialogContent className="max-h-[90vh] max-w-xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{courseForm?.id ? "تعديل الكورس" : "كورس جديد"}</DialogTitle>
            <DialogDescription>
              بيانات الكورس الأساسية. المحتوى (الوحدات والدروس) بيتضاف بعد الحفظ.
            </DialogDescription>
          </DialogHeader>
          {courseForm ? (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!courseForm.title.trim()) return;
                warnIfPublishing(courseForm.id, courseForm.is_published);
                courseMutation.mutate(courseForm);
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="course-title">عنوان الكورس</Label>
                <Input
                  id="course-title"
                  value={courseForm.title}
                  onChange={(event) =>
                    setCourseForm({ ...courseForm, title: event.target.value })
                  }
                  placeholder="مثال: Unit 1: A New Start"
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="course-desc">الوصف</Label>
                <Textarea
                  id="course-desc"
                  value={courseForm.description}
                  onChange={(event) =>
                    setCourseForm({ ...courseForm, description: event.target.value })
                  }
                  placeholder="وصف قصير يوضح للطالب محتوى الكورس وفايدته..."
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>الصف الدراسي</Label>
                  <Select
                    value={String(courseForm.grade_level)}
                    onValueChange={(value) =>
                      setCourseForm({
                        ...courseForm,
                        grade_level: Number(value) as GradeLevel,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {([1, 2, 3] as GradeLevel[]).map((grade) => (
                        <SelectItem key={grade} value={String(grade)}>
                          {GRADE_LABELS[grade]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>نوع الكورس</Label>
                  <Select
                    value={courseForm.course_type}
                    onValueChange={(value) =>
                      setCourseForm({
                        ...courseForm,
                        course_type: value as CourseType,
                      })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(COURSE_TYPE_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>الترم</Label>
                  <Select
                    value={courseForm.term}
                    onValueChange={(value) => setCourseForm({ ...courseForm, term: value })}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="1">الترم الأول</SelectItem>
                      <SelectItem value="2">الترم الثاني</SelectItem>
                      <SelectItem value="0">على مدار السنة</SelectItem>
                    </SelectContent>
                  </Select>
                  <p className="text-[10px] text-muted-foreground">
                    بيحدد أكواد الترم بتفتح إيه.
                  </p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="course-order">الترتيب</Label>
                  <Input
                    id="course-order"
                    type="number"
                    min={0}
                    value={courseForm.sort_order}
                    onChange={(event) =>
                      setCourseForm({ ...courseForm, sort_order: event.target.value })
                    }
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="course-thumb">صورة غلاف الكورس (اختياري)</Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="course-thumb"
                    dir="ltr"
                    value={courseForm.thumbnail_url}
                    onChange={(event) =>
                      setCourseForm({ ...courseForm, thumbnail_url: event.target.value })
                    }
                    placeholder="https://..."
                    className="font-en text-start"
                  />
                  <Button asChild variant="outline" size="sm" disabled={uploading === "cover"}>
                    <label className="cursor-pointer">
                      {uploading === "cover" ? (
                        <Loader2 className="animate-spin" />
                      ) : (
                        <Upload />
                      )}
                      رفع صورة
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) void uploadMedia(file, "cover");
                          event.currentTarget.value = "";
                        }}
                      />
                    </label>
                  </Button>
                </div>
                <p className="text-[10px] text-muted-foreground">
                  لو سبتها فاضية هيتم استخدام التصميم الثابت للكورس.
                </p>
                {courseForm.thumbnail_url ? (
                  <img
                    src={courseForm.thumbnail_url}
                    alt=""
                    className="mt-1 h-24 w-full rounded-lg border border-border object-cover"
                  />
                ) : null}
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border p-3">
                <div>
                  <Label>كورس مجاني</Label>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    متاح لكل الطلاب من غير كود.
                  </p>
                </div>
                <Switch
                  checked={courseForm.is_free}
                  aria-label="كورس مجاني"
                  onCheckedChange={(checked) =>
                    setCourseForm({ ...courseForm, is_free: checked })
                  }
                />
              </div>
              <div className="flex items-center justify-between rounded-xl border border-border p-3">
                <div>
                  <Label>منشور للطلاب</Label>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    أوقفه لو لسه بتجهّز المحتوى.
                  </p>
                </div>
                <Switch
                  checked={courseForm.is_published}
                  aria-label="نشر الكورس للطلاب"
                  onCheckedChange={(checked) =>
                    setCourseForm({ ...courseForm, is_published: checked })
                  }
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setCourseForm(null)}>
                  إلغاء
                </Button>
                <Button type="submit" disabled={!courseForm.title.trim() || courseMutation.isPending}>
                  {courseMutation.isPending ? <Loader2 className="animate-spin" /> : null}
                  حفظ الكورس
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Module dialog */}
      <Dialog open={moduleForm !== null} onOpenChange={(open) => !open && setModuleForm(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{moduleForm?.id ? "تعديل الوحدة" : "وحدة جديدة"}</DialogTitle>
            <DialogDescription>
              الوحدة بتجمّع دروس موضوع واحد، وبتظهر مرتبة في محتوى الكورس.
            </DialogDescription>
          </DialogHeader>
          {moduleForm ? (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!moduleForm.title.trim()) return;
                moduleMutation.mutate(moduleForm);
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="module-title">عنوان الوحدة</Label>
                <Input
                  id="module-title"
                  value={moduleForm.title}
                  onChange={(event) =>
                    setModuleForm({ ...moduleForm, title: event.target.value })
                  }
                  placeholder="مثال: Reading & Vocabulary"
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="module-order">الترتيب</Label>
                <Input
                  id="module-order"
                  type="number"
                  min={0}
                  value={moduleForm.sort_order}
                  onChange={(event) =>
                    setModuleForm({ ...moduleForm, sort_order: event.target.value })
                  }
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setModuleForm(null)}>
                  إلغاء
                </Button>
                <Button type="submit" disabled={!moduleForm.title.trim() || moduleMutation.isPending}>
                  {moduleMutation.isPending ? <Loader2 className="animate-spin" /> : null}
                  حفظ الوحدة
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      {/* Lesson dialog */}
      <Dialog open={audienceOpen} onOpenChange={setAudienceOpen}>
        <DialogContent className="max-h-[88vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>الحضور والوصول — {selected?.title}</DialogTitle>
            <DialogDescription>
              الطلاب اللي ليهم اشتراك أو فتحوا دروس أو اتمنعوا. من هنا تفتح الكورس أو تمنع
              طالب، والمنع بيتغلب على أي كود أو اشتراك.
            </DialogDescription>
          </DialogHeader>

          {audienceQuery.isLoading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, index) => (
                <Skeleton key={index} className="h-14 rounded-xl" />
              ))}
            </div>
          ) : (audienceQuery.data ?? []).length === 0 ? (
            <EmptyState
              className="border-0"
              icon={Users}
              title="مفيش طلاب على الكورس لسه"
              description="أول ما حد يفعّل كود أو تفتحه يدويًا هيظهر هنا مع تقدمه."
            />
          ) : (
            <div className="divide-y divide-border rounded-xl border border-border">
              {(audienceQuery.data ?? []).map((row: CourseAudienceRow) => (
                <div key={row.user_id} className="flex flex-wrap items-center gap-3 p-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-xs font-semibold">{row.full_name}</p>
                    <p className="mt-0.5 font-en text-[10px] text-muted-foreground" dir="ltr">
                      {row.phone}
                    </p>
                  </div>
                  <div className="text-center">
                    <p className="font-en text-xs font-bold">
                      {row.completed_lessons}/{row.tracked_lessons}
                    </p>
                    <p className="text-[10px] text-muted-foreground">دروس</p>
                  </div>
                  <div className="text-center">
                    <p className="text-[10px] font-medium">
                      {row.last_activity ? formatDate(row.last_activity) : "—"}
                    </p>
                    <p className="text-[10px] text-muted-foreground">آخر نشاط</p>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className={cn(
                        "rounded-full px-2 py-0.5 text-[10px] font-semibold",
                        row.blocked
                          ? "bg-danger/10 text-danger"
                          : row.enrolled
                            ? "bg-success-soft text-success-text"
                            : "bg-muted text-muted-foreground",
                      )}
                    >
                      {row.blocked ? "ممنوع" : row.enrolled ? "مفتوح" : "من غير اشتراك"}
                    </span>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={audienceEnrollmentMutation.isPending}
                      onClick={() =>
                        audienceEnrollmentMutation.mutate({
                          userId: row.user_id,
                          active: !row.enrolled,
                        })
                      }
                    >
                      {row.enrolled ? "إلغاء الفتح" : "فتح"}
                    </Button>
                    <Button
                      size="sm"
                      variant={row.blocked ? "secondary" : "destructive"}
                      disabled={blockMutation.isPending}
                      onClick={() =>
                        blockMutation.mutate({
                          userId: row.user_id,
                          blocked: !row.blocked,
                        })
                      }
                    >
                      {row.blocked ? "رفع المنع" : "منع"}
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={lessonForm !== null} onOpenChange={(open) => !open && setLessonForm(null)}>
        <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{lessonForm?.id ? "تعديل الدرس" : "درس جديد"}</DialogTitle>
            <DialogDescription>
              حدد نوع الدرس ومصدر الفيديو. الملخصات PDF والكويزات ليها حقولها الخاصة.
            </DialogDescription>
          </DialogHeader>
          {lessonForm ? (
            <form
              className="space-y-4"
              onSubmit={(event) => {
                event.preventDefault();
                if (!lessonForm.title.trim()) return;
                const needsVideo =
                  lessonForm.lesson_type === "explanation" ||
                  lessonForm.lesson_type === "homework_solution";
                if (needsVideo && !lessonForm.video_ref.trim()) {
                  toast.error("أضف مرجع الفيديو للدرس قبل الحفظ.");
                  return;
                }
                if (lessonForm.lesson_type === "pdf" && !lessonForm.pdf_url.trim()) {
                  toast.error("أضف رابط ملف الـ PDF قبل الحفظ.");
                  return;
                }
                if (Number(lessonForm.duration_minutes) < 1) {
                  toast.error("حدد مدة الدرس بالدقائق.");
                  return;
                }
                lessonMutation.mutate(lessonForm);
              }}
            >
              <div className="space-y-1.5">
                <Label htmlFor="lesson-title">عنوان الدرس</Label>
                <Input
                  id="lesson-title"
                  value={lessonForm.title}
                  onChange={(event) =>
                    setLessonForm({ ...lessonForm, title: event.target.value })
                  }
                  placeholder="مثال: Present Perfect vs Past Simple"
                  autoFocus
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label>نوع الدرس</Label>
                  <Select
                    value={lessonForm.lesson_type}
                    onValueChange={(value) =>
                      setLessonForm({ ...lessonForm, lesson_type: value as LessonType })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.entries(LESSON_TYPE_LABELS).map(([value, label]) => (
                        <SelectItem key={value} value={value}>
                          {label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lesson-duration">المدة (دقيقة)</Label>
                  <Input
                    id="lesson-duration"
                    type="number"
                    min={1}
                    value={lessonForm.duration_minutes}
                    onChange={(event) =>
                      setLessonForm({ ...lessonForm, duration_minutes: event.target.value })
                    }
                  />
                </div>
              </div>

              {lessonForm.lesson_type !== "quiz" ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label>مصدر الفيديو</Label>
                      <Select
                        value={lessonForm.video_provider}
                        onValueChange={(value) =>
                          setLessonForm({
                            ...lessonForm,
                            video_provider: value as VideoProvider,
                          })
                        }
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="youtube_unlisted">YouTube (Unlisted)</SelectItem>
                          <SelectItem value="r2">Cloudflare R2</SelectItem>
                          <SelectItem value="bunny">Bunny Stream</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="lesson-order">الترتيب</Label>
                      <Input
                        id="lesson-order"
                        type="number"
                        min={0}
                        value={lessonForm.sort_order}
                        onChange={(event) =>
                          setLessonForm({ ...lessonForm, sort_order: event.target.value })
                        }
                      />
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="lesson-video">مرجع الفيديو</Label>
                    <Input
                      id="lesson-video"
                      dir="ltr"
                      value={lessonForm.video_ref}
                      onChange={(event) =>
                        setLessonForm({ ...lessonForm, video_ref: event.target.value })
                      }
                      placeholder="YouTube ID أو object key أو رابط https"
                      className="font-en text-start"
                    />
                    <p className="text-[10px] leading-relaxed text-muted-foreground">
                      ارفع الفيديو على YouTube كـ «Unlisted» وحط الـ ID أو الرابط هنا، أو
                      استخدم مفتاح R2/Bunny بعد ضبط الـ CDN. رفع الفيديوهات مباشرة غير مدعوم
                      على الخطة المجانية.
                    </p>
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-gold/25 bg-gold-soft/50 p-3 text-[11px] leading-relaxed text-muted-foreground">
                  بعد حفظ درس الكويز، أنشئ كويزه وأضف أسئلته من صفحة
                  <span className="mx-1 font-semibold text-foreground">بنك الأسئلة</span>.
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="lesson-pdf">ملف الـ PDF (اختياري)</Label>
                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    id="lesson-pdf"
                    dir="ltr"
                    value={lessonForm.pdf_url}
                    onChange={(event) =>
                      setLessonForm({ ...lessonForm, pdf_url: event.target.value })
                    }
                    placeholder="https://.../summary.pdf"
                    className="font-en text-start"
                  />
                  <Button asChild variant="outline" size="sm" disabled={uploading === "pdf"}>
                    <label className="cursor-pointer">
                      {uploading === "pdf" ? <Loader2 className="animate-spin" /> : <Upload />}
                      رفع PDF
                      <input
                        type="file"
                        accept="application/pdf"
                        className="hidden"
                        onChange={(event) => {
                          const file = event.target.files?.[0];
                          if (file) void uploadMedia(file, "pdf");
                          event.currentTarget.value = "";
                        }}
                      />
                    </label>
                  </Button>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-border p-3">
                <div>
                  <Label>معاينة مجانية</Label>
                  <p className="mt-0.5 text-[10px] text-muted-foreground">
                    الطالب يقدر يفتح الدرس ده قبل الاشتراك.
                  </p>
                </div>
                <Switch
                  checked={lessonForm.is_free_preview}
                  aria-label="معاينة مجانية للدرس"
                  onCheckedChange={(checked) =>
                    setLessonForm({ ...lessonForm, is_free_preview: checked })
                  }
                />
              </div>

              <DialogFooter>
                <Button type="button" variant="ghost" onClick={() => setLessonForm(null)}>
                  إلغاء
                </Button>
                <Button type="submit" disabled={!lessonForm.title.trim() || lessonMutation.isPending}>
                  {lessonMutation.isPending ? <Loader2 className="animate-spin" /> : null}
                  حفظ الدرس
                </Button>
              </DialogFooter>
            </form>
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={
          deleteTarget?.kind === "course"
            ? "حذف الكورس؟"
            : deleteTarget?.kind === "module"
              ? "حذف الوحدة؟"
              : "حذف الدرس؟"
        }
        description={
          deleteTarget?.kind === "course"
            ? `هيتم حذف "${deleteTarget.title}" وكل الوحدات والدروس والكويزات والأكواد المرتبطة بيه. لو فيه اشتراكات أو محاولات طلاب، السيرفر هيمنع الحذف؛ استخدم الإخفاء بدلًا منه.`
            : deleteTarget?.kind === "module"
              ? `هيتم حذف وحدة "${deleteTarget.title}" وكل دروسها. العملية مش قابلة للتراجع.`
              : `هيتم حذف درس "${deleteTarget?.title ?? ""}". العملية مش قابلة للتراجع.`
        }
        confirmLabel="تأكيد الحذف"
        pending={
          deleteCourse.isPending || deleteModule.isPending || deleteLesson.isPending
        }
        onConfirm={() => {
          if (!deleteTarget) return;
          if (deleteTarget.kind === "course") deleteCourse.mutate(deleteTarget.id);
          else if (deleteTarget.kind === "module") deleteModule.mutate(deleteTarget.id);
          else deleteLesson.mutate(deleteTarget.id);
        }}
      />
    </div>
  );
}
